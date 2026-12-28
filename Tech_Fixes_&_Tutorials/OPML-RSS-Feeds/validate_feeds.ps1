<#
.SYNOPSIS
    Validates RSS/Atom feed URLs inside one or more OPML files concurrently.

.DESCRIPTION
    Parses OPML 2.0 files, extracts unique xmlUrl entries, fetches them concurrently
    over TLS 1.2+, follows redirects, and checks for a valid <rss>, <feed>, or <rdf:RDF>
    XML root. Reddit .rss endpoints are checked sequentially with a descriptive User-Agent
    and brief delay to avoid HTTP 429 rate-limiting.

.PARAMETER Path
    Path to a single .opml file or a directory containing .opml files.
    Defaults to all *.opml files in the script directory.

.PARAMETER ThrottleLimit
    Number of concurrent checks for non-Reddit feeds (default: 12).

.PARAMETER TimeoutSeconds
    HTTP request timeout in seconds (default: 12).

.PARAMETER ExportCsv
    Optional path to export detailed validation results as CSV.

.PARAMETER Quiet
    Only print summary and failed feeds.
#>
[CmdletBinding()]
param(
    [string]$Path = "",
    [int]$ThrottleLimit = 12,
    [int]$TimeoutSeconds = 12,
    [string]$ExportCsv = "",
    [switch]$Quiet
)

$ErrorActionPreference = "Stop"

# Enable TLS 1.2 (and 1.3 if supported by OS/.NET)
$protocols = [Net.SecurityProtocolType]::Tls12
try {
    $protocols = $protocols -bor [Net.SecurityProtocolType]::Tls13
} catch {}
[Net.ServicePointManager]::SecurityProtocol = $protocols
[Net.ServicePointManager]::DefaultConnectionLimit = 64

if ([string]::IsNullOrWhiteSpace($Path)) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    $opmlFiles = Get-ChildItem -Path $scriptDir -Filter "*.opml" | Sort-Object Name
} elseif (Test-Path -Path $Path -PathType Container) {
    $opmlFiles = Get-ChildItem -Path $Path -Filter "*.opml" | Sort-Object Name
} elseif (Test-Path -Path $Path -PathType Leaf) {
    $opmlFiles = @(Get-Item -Path $Path)
} else {
    throw "Path not found: $Path"
}

if ($opmlFiles.Count -eq 0) {
    Write-Host "No .opml files found." -ForegroundColor Yellow
    exit 1
}

# Parse OPML files and gather unique feeds
$feedMap = [ordered]@{}
$xmlErrors = 0

foreach ($file in $opmlFiles) {
    try {
        [xml]$doc = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
    } catch {
        Write-Host "[XML ERROR] $($file.Name): $($_.Exception.Message)" -ForegroundColor Red
        $xmlErrors++
        continue
    }

    $rssNodes = $doc.SelectNodes("//outline[@xmlUrl]")
    $seenInFile = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $dupesInFile = 0

    foreach ($node in $rssNodes) {
        $url = $node.GetAttribute("xmlUrl")
        $title = $node.GetAttribute("title")
        if ([string]::IsNullOrWhiteSpace($title)) {
            $title = $node.GetAttribute("text")
        }
        if ([string]::IsNullOrWhiteSpace($url)) { continue }

        if (-not $seenInFile.Add($url)) {
            $dupesInFile++
        }
        if (-not $feedMap.Contains($url)) {
            $feedMap[$url] = [pscustomobject]@{
                Title  = $title
                XmlUrl = $url
                Source = $file.Name
            }
        }
    }

    if (-not $Quiet) {
        $dupeColor = if ($dupesInFile -gt 0) { "Yellow" } else { "Green" }
        Write-Host ("Parsed {0}: {1} feeds, {2} duplicates" -f $file.Name, $rssNodes.Count, $dupesInFile) -ForegroundColor $dupeColor
    }
}

$allFeeds = @($feedMap.Values)
Write-Host ("`nChecking {0} unique feed URL(s) (Timeout: {1}s, Throttle: {2})..." -f $allFeeds.Count, $TimeoutSeconds, $ThrottleLimit) -ForegroundColor Cyan

# Helper scriptblock for validating a single feed URL
$testScript = {
    param($Feed, $TimeoutSeconds, $UserAgent)

    $protocols = [Net.SecurityProtocolType]::Tls12
    try {
        $protocols = $protocols -bor [Net.SecurityProtocolType]::Tls13
    } catch {}
    [Net.ServicePointManager]::SecurityProtocol = $protocols

    $url = $Feed.XmlUrl
    $result = [pscustomobject]@{
        Title       = $Feed.Title
        XmlUrl      = $url
        FinalUrl    = ""
        Status      = "FAIL"
        HttpCode    = 0
        FeedType    = ""
        Error       = ""
        Redirected  = $false
        Source      = $Feed.Source
    }

    try {
        $req = [System.Net.HttpWebRequest]::Create($url)
        $req.Method = "GET"
        $req.Timeout = $TimeoutSeconds * 1000
        $req.ReadWriteTimeout = $TimeoutSeconds * 1000
        $req.AllowAutoRedirect = $true
        $req.MaximumAutomaticRedirections = 10
        $req.UserAgent = $UserAgent
        $req.Accept = "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5"
        $req.AutomaticDecompression = [System.Net.DecompressionMethods]::GZip -bor [System.Net.DecompressionMethods]::Deflate

        $resp = $null
        try {
            $resp = [System.Net.HttpWebResponse]$req.GetResponse()
            $result.HttpCode = [int]$resp.StatusCode
            $result.FinalUrl = $resp.ResponseUri.AbsoluteUri
            $result.Redirected = ($result.FinalUrl -ne $url)

            $stream = $resp.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8, $true)
            # Read first 16 KB (enough to verify feed root even for huge feeds)
            $buffer = New-Object char[] 16384
            $readCount = $reader.ReadBlock($buffer, 0, $buffer.Length)
            $snippet = New-Object string ($buffer, 0, $readCount)
            $reader.Close()
            $stream.Close()

            $trimmed = $snippet.TrimStart([char]0xFEFF, ' ', "`t", "`r", "`n")

            if ($trimmed -match '(?is)<\s*rss(\s|>)' -or $trimmed -match '(?is)<\?xml.*?<\s*rss(\s|>)') {
                $result.Status = "OK"
                $result.FeedType = "RSS"
            } elseif ($trimmed -match '(?is)<\s*feed(\s|>)' -or $trimmed -match '(?is)<\?xml.*?<\s*feed(\s|>)') {
                $result.Status = "OK"
                $result.FeedType = "Atom"
            } elseif ($trimmed -match '(?is)<\s*rdf:RDF(\s|>)' -or $trimmed -match '(?is)<\?xml.*?<\s*rdf:RDF(\s|>)') {
                $result.Status = "OK"
                $result.FeedType = "RDF"
            } elseif ($trimmed -match '(?is)<\?xml' -and $trimmed -match '(?is)(xmlns[^>]*rss|xmlns[^>]*atom|xmlns[^>]*purl\.org/rss)') {
                $result.Status = "OK"
                $result.FeedType = "XML-Feed"
            } else {
                $result.Status = "FAIL"
                $result.Error = "Not RSS/Atom XML (starts with: " + ($trimmed.Substring(0, [Math]::Min(60, $trimmed.Length)) -replace '[\r\n]+', ' ') + ")"
            }
        } finally {
            if ($null -ne $resp) { $resp.Close() }
        }
    } catch [System.Net.WebException] {
        $we = $_.Exception
        if ($we.Response -is [System.Net.HttpWebResponse]) {
            $httpResp = [System.Net.HttpWebResponse]$we.Response
            $result.HttpCode = [int]$httpResp.StatusCode
            $result.FinalUrl = $httpResp.ResponseUri.AbsoluteUri
            $result.Error = "HTTP $($result.HttpCode) $($httpResp.StatusDescription)"
            $httpResp.Close()
        } else {
            $result.Error = $we.Message
        }
    } catch {
        $result.Error = $_.Exception.Message
    }

    # Fallback via system curl.exe (handles HTTP 308, HTTP/2, and stricter TLS/Accept servers cleanly)
    if ($result.Status -ne "OK" -and (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
        try {
            $tmpFile = [System.IO.Path]::GetTempFileName()
            try {
                $curlMeta = & curl.exe -sL -m $TimeoutSeconds -o $tmpFile -w "%{http_code}|%{url_effective}" -A $UserAgent $url 2>$null
                if ($curlMeta -match '^(\d{3})\|(.+)$') {
                    $code = [int]$Matches[1]
                    $effUrl = $Matches[2]
                    if ($code -eq 200 -and (Test-Path $tmpFile)) {
                        $bytes = [System.IO.File]::ReadAllBytes($tmpFile)
                        $maxLen = [Math]::Min(16384, $bytes.Length)
                        $snippet = [System.Text.Encoding]::UTF8.GetString($bytes, 0, $maxLen)
                        $trimmed = $snippet.TrimStart([char]0xFEFF, ' ', "`t", "`r", "`n")
                        if ($trimmed -match '(?is)<\s*rss(\s|>)' -or $trimmed -match '(?is)<\?xml.*?<\s*rss(\s|>)') {
                            $result.Status = "OK"; $result.FeedType = "RSS"; $result.HttpCode = 200; $result.FinalUrl = $effUrl; $result.Redirected = ($effUrl -ne $url); $result.Error = ""
                        } elseif ($trimmed -match '(?is)<\s*feed(\s|>)' -or $trimmed -match '(?is)<\?xml.*?<\s*feed(\s|>)') {
                            $result.Status = "OK"; $result.FeedType = "Atom"; $result.HttpCode = 200; $result.FinalUrl = $effUrl; $result.Redirected = ($effUrl -ne $url); $result.Error = ""
                        } elseif ($trimmed -match '(?is)<\s*rdf:RDF(\s|>)' -or $trimmed -match '(?is)<\?xml.*?<\s*rdf:RDF(\s|>)') {
                            $result.Status = "OK"; $result.FeedType = "RDF"; $result.HttpCode = 200; $result.FinalUrl = $effUrl; $result.Redirected = ($effUrl -ne $url); $result.Error = ""
                        }
                    }
                }
            } finally {
                Remove-Item $tmpFile -Force -ErrorAction SilentlyContinue
            }
        } catch {}
    }

    return $result
}

$redditFeeds = @($allFeeds | Where-Object { $_.XmlUrl -match '(?i)reddit\.com' })
$regularFeeds = @($allFeeds | Where-Object { $_.XmlUrl -notmatch '(?i)reddit\.com' })

$results = New-Object System.Collections.Generic.List[object]

# Check regular feeds concurrently using a RunspacePool
if ($regularFeeds.Count -gt 0) {
    $pool = [runspacefactory]::CreateRunspacePool(1, $ThrottleLimit)
    $pool.Open()
    $jobs = New-Object System.Collections.Generic.List[object]

    $defaultUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 OPMLFeedValidator/1.0"

    foreach ($feed in $regularFeeds) {
        $ps = [powershell]::Create()
        $ps.RunspacePool = $pool
        [void]$ps.AddScript($testScript).AddArgument($feed).AddArgument($TimeoutSeconds).AddArgument($defaultUA)
        $handle = $ps.BeginInvoke()
        $jobs.Add([pscustomobject]@{ Pipe = $ps; Handle = $handle })
    }

    foreach ($job in $jobs) {
        try {
            $res = $job.Pipe.EndInvoke($job.Handle)
            foreach ($r in $res) { $results.Add($r) }
        } finally {
            $job.Pipe.Dispose()
        }
    }
    $pool.Close()
    $pool.Dispose()
}

# Check Reddit feeds politely (sequential + brief pause + descriptive User-Agent)
if ($redditFeeds.Count -gt 0) {
    $redditUA = "windows:opml-rss-validator:v1.0 (by /u/opml_curator)"
    foreach ($feed in $redditFeeds) {
        $res = & $testScript $feed $TimeoutSeconds $redditUA
        $results.Add($res)
        if ($redditFeeds.Count -gt 1) {
            Start-Sleep -Milliseconds 1200
        }
    }
}

# Print results
$okList = @($results | Where-Object { $_.Status -eq "OK" })
$failList = @($results | Where-Object { $_.Status -ne "OK" })
$redirList = @($okList | Where-Object { $_.Redirected })

if (-not $Quiet) {
    foreach ($r in ($results | Sort-Object Status, Title)) {
        if ($r.Status -eq "OK") {
            $redirTag = if ($r.Redirected) { " -> [REDIRECT]" } else { "" }
            Write-Host ("  [OK:{0,-4}] {1}{2}" -f $r.FeedType, $r.Title, $redirTag) -ForegroundColor Green
        } else {
            Write-Host ("  [FAIL    ] {0} | {1} | {2}" -f $r.Title, $r.Error, $r.XmlUrl) -ForegroundColor Red
        }
    }
} elseif ($failList.Count -gt 0) {
    Write-Host "`nFailed feeds:" -ForegroundColor Red
    foreach ($r in $failList) {
        Write-Host ("  [FAIL] {0} | {1} | {2}" -f $r.Title, $r.Error, $r.XmlUrl) -ForegroundColor Red
    }
}

Write-Host "`n========== VALIDATION SUMMARY ==========" -ForegroundColor Cyan
Write-Host ("Files Checked : {0} (XML Errors: {1})" -f $opmlFiles.Count, $xmlErrors)
Write-Host ("Unique Feeds  : {0}" -f $results.Count)
Write-Host ("Healthy (OK)  : {0} ({1:N1}%)" -f $okList.Count, $(if ($results.Count -gt 0) { ($okList.Count / $results.Count) * 100 } else { 0 })) -ForegroundColor Green
Write-Host ("Redirected OK : {0}" -f $redirList.Count) -ForegroundColor Yellow
Write-Host ("Failed        : {0}" -f $failList.Count) -ForegroundColor $(if ($failList.Count -gt 0) { "Red" } else { "Green" })

if (-not [string]::IsNullOrWhiteSpace($ExportCsv)) {
    $results | Sort-Object Status, Source, Title | Export-Csv -LiteralPath $ExportCsv -NoTypeInformation -Encoding UTF8
    Write-Host ("Exported CSV  : {0}" -f $ExportCsv) -ForegroundColor Cyan
}

if ($xmlErrors -gt 0) { exit 2 }
if ($failList.Count -gt 0) { exit 1 }
exit 0
