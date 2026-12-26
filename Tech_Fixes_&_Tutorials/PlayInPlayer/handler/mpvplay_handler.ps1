param(
    [string]$Uri,
    [switch]$DryRun
)

$ErrorActionPreference = "Continue"

Add-Type -AssemblyName System.IO.Compression.FileSystem -ErrorAction SilentlyContinue

$SubDir        = Join-Path $env:TEMP "PlayInPlayer_subs"
if (-not (Test-Path $SubDir)) { New-Item -ItemType Directory -Path $SubDir -Force | Out-Null }
$LogFile       = Join-Path $SubDir "last_launch.log"
$PotPlayerPath = "D:\Installed Software\PotPlayer\PotPlayerMini64.exe"
$DefaultUA     = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

function Write-Log([string]$msg) {
    $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $msg"
    try { Add-Content -Path $LogFile -Value $line -Encoding UTF8 } catch {}
    if ($DryRun) { Write-Host $line }
}

function Cleanup-OldSubtitles {
    try {
        $cutoff = (Get-Date).AddDays(-3)
        Get-ChildItem -Path $SubDir -File -ErrorAction SilentlyContinue |
            Where-Object {
                ($_.Name -match '^sub_.*\.(srt|vtt|ass|ssa)$' -or $_.Name -like '*.raw') -and
                $_.LastWriteTime -lt $cutoff
            } |
            Remove-Item -Force -ErrorAction SilentlyContinue
    } catch {}
}

function Find-Mpv {
    foreach ($p in @(
        "C:\Program Files\MPV Player\mpv.exe",
        "C:\Program Files\mpv\mpv.exe",
        "C:\Program Files (x86)\mpv\mpv.exe",
        "$env:LOCALAPPDATA\Programs\mpv\mpv.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\mpv.exe"
    )) {
        if (Test-Path $p) { return $p }
    }
    $cmd = Get-Command "mpv" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $wingetPkg = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "mpv.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($wingetPkg) { return $wingetPkg.FullName }
    return $null
}

function Find-Streamlink {
    foreach ($p in @(
        "C:\Program Files\Streamlink\bin\streamlink.exe",
        "C:\Program Files (x86)\Streamlink\bin\streamlink.exe",
        "$env:LOCALAPPDATA\Programs\Streamlink\bin\streamlink.exe"
    )) {
        if (Test-Path $p) { return $p }
    }
    $cmd = Get-Command "streamlink" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

function Get-OriginFromUrl([string]$url) {
    try {
        $u = [System.Uri]$url
        if ($u.Scheme -and $u.Host) {
            return "$($u.Scheme)://$($u.Authority)"
        }
    } catch {}
    return $null
}

function Decode-Base64Url([string]$b64url) {
    $clean = $b64url.Trim().TrimEnd('/')
    $clean = $clean -replace '\s+', ''
    $clean = $clean.Replace('-', '+').Replace('_', '/')
    switch ($clean.Length % 4) {
        2 { $clean += "==" }
        3 { $clean += "=" }
    }
    $bytes = [System.Convert]::FromBase64String($clean)
    return [System.Text.Encoding]::UTF8.GetString($bytes)
}

function Clean-MediaTitle([string]$rawTitle, $seasonIn, $episodeIn) {
    $s = if ($null -ne $seasonIn -and "$seasonIn" -match '^\d+$') { [int]$seasonIn } else { 0 }
    $e = if ($null -ne $episodeIn -and "$episodeIn" -match '^\d+$') { [int]$episodeIn } else { 0 }
    $year = $null

    if ([string]::IsNullOrWhiteSpace($rawTitle)) {
        return [PSCustomObject]@{ Query = ""; Year = $null; Season = $s; Episode = $e }
    }

    $t = $rawTitle.Trim()

    # Strip trailing " - SiteName" / " | SiteName"
    $t = $t -replace '\s+[\|\-\u2013\u2014]\s+[^\|\-\u2013\u2014]{2,40}$', ''

    # Detect SxxExx or Season X Episode Y if not explicitly provided
    if ($s -le 0 -and $t -match '(?i)\bS(\d{1,2})\s*E(\d{1,3})\b') {
        $s = [int]$matches[1]
        $e = [int]$matches[2]
        $t = $t -replace '(?i)\bS\d{1,2}\s*E\d{1,3}\b.*$', ''
    } elseif ($s -le 0 -and $t -match '(?i)\bSeason\s+(\d{1,2})\s*(?:Episode|Ep\.?)\s*(\d{1,3})\b') {
        $s = [int]$matches[1]
        $e = [int]$matches[2]
        $t = $t -replace '(?i)\bSeason\s+\d{1,2}\s*(?:Episode|Ep\.?)\s*\d{1,3}\b.*$', ''
    } elseif ($e -le 0 -and $t -match '(?i)\b(?:Episode|Ep\.?)\s*(\d{1,3})\b') {
        $e = [int]$matches[1]
        $t = $t -replace '(?i)\b(?:Episode|Ep\.?)\s*\d{1,3}\b.*$', ''
    }

    # Extract 4-digit year
    if ($t -match '\(((?:19|20)\d{2})\)') {
        $year = $matches[1]
    } elseif ($t -match '\b((?:19|20)\d{2})\b') {
        $year = $matches[1]
    }
    if ($year) {
        $t = $t -replace "\(\s*$year\s*\)", ''
        $t = $t -replace "\b$year\b", ''
    }

    # Strip common streaming site noise
    $t = $t -replace '(?i)^\s*watch\s+', ''
    $t = $t -replace '(?i)\b(full\s+movie|online\s+free|watch\s+online|free\s+streaming|online|free|hd|fhd|uhd|4k|2160p|1080p|720p|480p|bluray|web-dl|webrip|hdrip|camrip|eng\s+sub|subbed|dubbed)\b', ''
    $t = $t -replace '[\[\]\(\)]', ' '
    $t = $t -replace '\s*[\|\-\u2013\u2014:]+\s*$', ''
    $t = ($t -replace '\s{2,}', ' ').Trim()

    return [PSCustomObject]@{
        Query   = $t
        Year    = $year
        Season  = $s
        Episode = $e
    }
}

function Download-SubtitleFile([string]$url, [string]$destPath, [string]$referer = "") {
    $tempRaw = "$destPath.raw"
    try {
        $headers = @{}
        if (-not $referer) {
            if ($url -match 'yifysubtitles\.ch') { $referer = "https://yifysubtitles.ch/" }
            elseif ($url -match 'yts-subs\.com') { $referer = "https://yts-subs.com/" }
        }
        if ($referer) { $headers["Referer"] = $referer }

        Invoke-WebRequest -Uri $url -OutFile $tempRaw -UserAgent $DefaultUA -Headers $headers -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
        if (-not (Test-Path $tempRaw) -or (Get-Item $tempRaw).Length -eq 0) {
            return $false
        }

        $bytes = [System.IO.File]::ReadAllBytes($tempRaw)
        $isZip  = ($bytes.Length -ge 2 -and $bytes[0] -eq 0x50 -and $bytes[1] -eq 0x4B)
        $isGzip = ($url -match '\.gz(\?|$)') -or ($bytes.Length -ge 2 -and $bytes[0] -eq 0x1F -and $bytes[1] -eq 0x8B)

        if ($isZip) {
            $zip = [System.IO.Compression.ZipFile]::OpenRead($tempRaw)
            try {
                $entries = @($zip.Entries | Where-Object {
                    $_.FullName -notmatch '__MACOSX' -and
                    $_.Name -match '\.(srt|vtt|ass|ssa)$' -and
                    $_.Length -gt 0
                })
                if ($entries.Count -eq 0) {
                    Write-Log "ZIP archive contained no .srt/.vtt/.ass file: $url"
                    return $false
                }
                # Prefer .srt first, then largest subtitle file
                $best = $entries | Sort-Object @{ Expression = { if ($_.Name -match '\.srt$') { 0 } else { 1 } } }, @{ Expression = { -$_.Length } } | Select-Object -First 1
                [System.IO.Compression.ZipFileExtensions]::ExtractToFile($best, $destPath, $true)
                Write-Log "Extracted ZIP subtitle '$($best.Name)' -> $destPath"
            } finally {
                $zip.Dispose()
            }
            Remove-Item $tempRaw -Force -ErrorAction SilentlyContinue
        } elseif ($isGzip) {
            $inStream  = New-Object System.IO.MemoryStream(,$bytes)
            $gzStream  = New-Object System.IO.Compression.GZipStream($inStream, [System.IO.Compression.CompressionMode]::Decompress)
            $outStream = [System.IO.File]::Create($destPath)
            try {
                $gzStream.CopyTo($outStream)
            } finally {
                $outStream.Dispose()
                $gzStream.Dispose()
                $inStream.Dispose()
            }
            Remove-Item $tempRaw -Force -ErrorAction SilentlyContinue
            Write-Log "Downloaded & decompressed gzip subtitle: $destPath"
        } else {
            Move-Item -Path $tempRaw -Destination $destPath -Force
            Write-Log "Downloaded subtitle: $destPath"
        }
        return ((Test-Path $destPath) -and (Get-Item $destPath).Length -gt 0)
    } catch {
        Remove-Item $tempRaw -Force -ErrorAction SilentlyContinue
        Write-Log "Failed downloading subtitle ($url): $($_.Exception.Message)"
        return $false
    }
}

function Get-Lang2Code([string]$lang3) {
    $map = @{
        "eng" = "en"; "ben" = "bn"; "hin" = "hi"; "spa" = "es"
        "ara" = "ar"; "jpn" = "ja"; "kor" = "ko"; "fre" = "fr"
    }
    $k = if ($lang3) { $lang3.Trim().ToLower() } else { "eng" }
    if ($map.ContainsKey($k)) { return $map[$k] }
    return "en"
}

function Get-LangDisplayName([string]$lang3) {
    $map = @{ "ben" = "Bengali"; "eng" = "English" }
    if ($map.ContainsKey($lang3)) { return $map[$lang3] }
    return ""
}

function Fetch-YifyAndYtsSubs([string]$imdbId, [string]$targetLang, [int]$maxCount) {
    $downloaded = New-Object System.Collections.Generic.List[string]
    $langName = Get-LangDisplayName $targetLang
    if (-not $langName -or $maxCount -le 0) { return $downloaded }

    $sources = @(
        @{ Name = "YIFY"; Page = "https://yifysubtitles.ch/movie-imdb/$imdbId"; ZipPrefix = "https://yifysubtitles.ch/subtitle/"; Ref = "https://yifysubtitles.ch/" },
        @{ Name = "YTS";  Page = "https://yts-subs.com/movie-imdb/$imdbId";    ZipPrefix = "https://subtitles.yts-subs.com/subtitles/"; Ref = "https://yts-subs.com/" }
    )

    foreach ($src in $sources) {
        if ($downloaded.Count -ge $maxCount) { break }
        try {
            Write-Log "Querying $($src.Name) ($targetLang): $($src.Page)"
            $html = (Invoke-WebRequest -Uri $src.Page -UserAgent $DefaultUA -UseBasicParsing -TimeoutSec 8 -ErrorAction Stop).Content
            $rows = [regex]::Matches($html, '<tr[^>]*data-id="\d+"[^>]*>[\s\S]*?</tr>')
            $candidates = New-Object System.Collections.Generic.List[object]
            foreach ($r in $rows) {
                $v = $r.Value
                if ($v -notmatch "sub-lang`">\s*$([regex]::Escape($langName))\s*<") { continue }
                if ($v -notmatch 'href="/subtitles/([^"]+)"') { continue }
                $slug = $matches[1]
                $rating = 0
                if ($v -match 'rating-cell[^>]*>\s*<span[^>]*>\s*(-?\d+)\s*<') {
                    $rating = [int]$matches[1]
                }
                $candidates.Add([PSCustomObject]@{ Slug = $slug; Rating = $rating; ZipUrl = "$($src.ZipPrefix)$slug.zip" })
            }
            $sorted = $candidates | Sort-Object Rating -Descending
            foreach ($c in $sorted) {
                if ($downloaded.Count -ge $maxCount) { break }
                $safeName = ($c.Slug -replace '[^a-zA-Z0-9_\-]', '_')
                if ($safeName.Length -gt 60) { $safeName = $safeName.Substring($safeName.Length - 60) }
                $outFile = Join-Path $SubDir "sub_$($src.Name.ToLower())_${targetLang}_$safeName.srt"
                if (Download-SubtitleFile -url $c.ZipUrl -destPath $outFile -referer $src.Ref) {
                    $downloaded.Add($outFile)
                }
            }
        } catch {
            Write-Log "$($src.Name) lookup failed: $($_.Exception.Message)"
        }
    }

    return $downloaded
}

function Fetch-SubdlSubs([string]$apiKey, [string]$imdbId, [string]$mediaType, [int]$season, [int]$episode, [string]$targetLang, [int]$maxCount) {
    $downloaded = New-Object System.Collections.Generic.List[string]
    if ([string]::IsNullOrWhiteSpace($apiKey) -or $maxCount -le 0) { return $downloaded }

    try {
        $lang2 = (Get-Lang2Code $targetLang).ToUpper()
        $subdlType = if ($mediaType -eq "series") { "tv" } else { "movie" }
        $qs = "api_key=$([System.Uri]::EscapeDataString($apiKey))&imdb_id=$([System.Uri]::EscapeDataString($imdbId))&languages=$lang2&type=$subdlType"
        if ($subdlType -eq "tv") {
            $qs += "&season_number=$season&episode_number=$episode"
        }
        # Never log api_key
        Write-Log "Querying SubDL ($targetLang / $lang2) for $imdbId [$subdlType]"
        $resp = Invoke-RestMethod -Uri "https://api.subdl.com/api/v1/subtitles?$qs" -TimeoutSec 8 -ErrorAction Stop
        if (-not $resp -or -not $resp.subtitles) { return $downloaded }

        $idx = 0
        foreach ($sub in (@($resp.subtitles) | Where-Object { $_.url } | Select-Object -First $maxCount)) {
            $idx++
            $dlUrl = if ($sub.url -match '^https?://') { $sub.url } else { "https://dl.subdl.com$($sub.url)" }
            $outFile = Join-Path $SubDir "sub_subdl_${targetLang}_${imdbId}_${idx}.srt"
            if (Download-SubtitleFile -url $dlUrl -destPath $outFile) {
                $downloaded.Add($outFile)
            }
        }
    } catch {
        Write-Log "SubDL request failed: $($_.Exception.Message)"
    }

    return $downloaded
}

function Fetch-SubsForSingleLang([string]$imdbId, [string]$typeNorm, [int]$sNum, [int]$eNum, [string]$lang3, [string]$showName, [string]$subdlKey, [int]$limit) {
    $downloaded = New-Object System.Collections.Generic.List[string]
    if ($limit -le 0) { return $downloaded }

    # 1) Optional SubDL (best for rare Bangla & TV shows)
    if ($subdlKey -and $downloaded.Count -lt $limit) {
        $need = $limit - $downloaded.Count
        $subdlFiles = Fetch-SubdlSubs -apiKey $subdlKey -imdbId $imdbId -mediaType $typeNorm -season $sNum -episode $eNum -targetLang $lang3 -maxCount $need
        foreach ($f in $subdlFiles) { $downloaded.Add($f) }
    }

    # 2) YIFY Subtitles + YTS-Subs (movies, English & Bangla)
    if ($typeNorm -eq "movie" -and ($lang3 -eq "ben" -or $lang3 -eq "eng") -and $downloaded.Count -lt $limit) {
        $need = $limit - $downloaded.Count
        $yFiles = Fetch-YifyAndYtsSubs -imdbId $imdbId -targetLang $lang3 -maxCount $need
        foreach ($f in $yFiles) { $downloaded.Add($f) }
    }

    # 3) OpenSubtitles Legacy REST (strictly $lang3 — no premature English fallback!)
    if ($downloaded.Count -lt $limit) {
        try {
            $numId = $imdbId -replace '^tt', ''
            if ($typeNorm -eq "series") {
                $osRestUrl = "https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}/sublanguageid-${lang3}"
            } else {
                $osRestUrl = "https://rest.opensubtitles.org/search/imdbid-${numId}/sublanguageid-${lang3}"
            }
            Write-Log "Querying OS-REST ($lang3): $osRestUrl"
            $hdr = @{ "X-User-Agent" = "TemporaryUserAgent"; "User-Agent" = $DefaultUA }
            $osResp = Invoke-RestMethod -Uri $osRestUrl -Headers $hdr -TimeoutSec 8 -ErrorAction Stop
            $osList = @($osResp | Where-Object { $_.SubDownloadLink } | Sort-Object { [int]($_.SubDownloadsCnt) } -Descending)
            foreach ($sub in $osList) {
                if ($downloaded.Count -ge $limit) { break }
                $outFile = Join-Path $SubDir "sub_os_${lang3}_$($sub.IDSubtitleFile).srt"
                if (Download-SubtitleFile -url $sub.SubDownloadLink -destPath $outFile) {
                    $downloaded.Add($outFile)
                }
            }
        } catch {
            Write-Log "OS-REST ($lang3) failed: $($_.Exception.Message)"
        }
    }

    # 4) OpenSubtitles v3 (strictly $lang3 — no premature English fallback!)
    if ($downloaded.Count -lt $limit) {
        try {
            if ($typeNorm -eq "series") {
                $subApi = "https://opensubtitles-v3.strem.io/subtitles/series/${imdbId}:${sNum}:${eNum}.json"
            } else {
                $subApi = "https://opensubtitles-v3.strem.io/subtitles/movie/${imdbId}.json"
            }
            Write-Log "Querying OS-v3 ($lang3): $subApi"
            $subResp = Invoke-RestMethod -Uri $subApi -TimeoutSec 6 -ErrorAction Stop
            $picks = @(@($subResp.subtitles) | Where-Object { $_.lang -eq $lang3 -and $_.url })
            foreach ($sub in $picks) {
                if ($downloaded.Count -ge $limit) { break }
                $outFile = Join-Path $SubDir "sub_v3_${lang3}_$($sub.id).srt"
                if (Download-SubtitleFile -url $sub.url -destPath $outFile) {
                    $downloaded.Add($outFile)
                }
            }
        } catch {
            Write-Log "OS-v3 ($lang3) failed: $($_.Exception.Message)"
        }
    }

    # 5) Gestdown / Addic7ed (TV series)
    if ($typeNorm -eq "series" -and $downloaded.Count -lt $limit -and -not [string]::IsNullOrWhiteSpace($showName)) {
        try {
            $lang2 = Get-Lang2Code $lang3
            $encShow = [System.Uri]::EscapeDataString($showName)
            Write-Log "Querying Gestdown/Addic7ed for '$showName' S${sNum}E${eNum} ($lang2)"
            $gs = Invoke-RestMethod -Uri "https://api.gestdown.info/shows/search/$encShow" -TimeoutSec 6 -ErrorAction Stop
            $show = if ($gs.shows -and $gs.shows.Count -gt 0) { $gs.shows[0] } else { $null }
            if ($show -and $show.id) {
                $gr = Invoke-RestMethod -Uri "https://api.gestdown.info/subtitles/get/$($show.id)/${sNum}/${eNum}/${lang2}" -TimeoutSec 6 -ErrorAction Stop
                foreach ($sub in (@($gr.matchingSubtitles) | Where-Object { $_.subtitleId })) {
                    if ($downloaded.Count -ge $limit) { break }
                    $dlUrl = "https://api.gestdown.info/subtitles/download/$($sub.subtitleId)"
                    $outFile = Join-Path $SubDir "sub_add_${lang3}_$($sub.subtitleId).srt"
                    if (Download-SubtitleFile -url $dlUrl -destPath $outFile) {
                        $downloaded.Add($outFile)
                    }
                }
            }
        } catch {
            Write-Log "Gestdown ($lang3) failed: $($_.Exception.Message)"
        }
    }

    return $downloaded
}

function Fetch-SubsByImdbId([string]$imdbId, [string]$mediaType, [int]$season, [int]$episode, [string]$subLang, [string]$showName = "", [string]$subdlKey = "") {
    $downloaded = New-Object System.Collections.Generic.List[string]
    $typeNorm = if ($mediaType -eq "series") { "series" } else { "movie" }
    $targetLang = if ([string]::IsNullOrWhiteSpace($subLang)) { "eng" } else { $subLang.Trim().ToLower() }
    $sNum = if ($season -gt 0) { $season } else { 1 }
    $eNum = if ($episode -gt 0) { $episode } else { 1 }

    if ($targetLang -eq "dual") {
        Write-Log "Dual mode (BN + EN): fetching up to 2 Bangla + 2 English subtitles."
        $bnFiles = Fetch-SubsForSingleLang -imdbId $imdbId -typeNorm $typeNorm -sNum $sNum -eNum $eNum -lang3 "ben" -showName $showName -subdlKey $subdlKey -limit 2
        foreach ($f in $bnFiles) { $downloaded.Add($f) }

        $enFiles = Fetch-SubsForSingleLang -imdbId $imdbId -typeNorm $typeNorm -sNum $sNum -eNum $eNum -lang3 "eng" -showName $showName -subdlKey $subdlKey -limit 2
        foreach ($f in $enFiles) { $downloaded.Add($f) }
        return $downloaded
    }

    $primaryFiles = Fetch-SubsForSingleLang -imdbId $imdbId -typeNorm $typeNorm -sNum $sNum -eNum $eNum -lang3 $targetLang -showName $showName -subdlKey $subdlKey -limit 3
    foreach ($f in $primaryFiles) { $downloaded.Add($f) }

    # Only fall back to English if ALL providers returned 0 subtitles for $targetLang
    if ($downloaded.Count -eq 0 -and $targetLang -ne "eng") {
        Write-Log "All providers returned 0 '$targetLang' subtitles; falling back to 'eng'."
        $fallbackFiles = Fetch-SubsForSingleLang -imdbId $imdbId -typeNorm $typeNorm -sNum $sNum -eNum $eNum -lang3 "eng" -showName $showName -subdlKey $subdlKey -limit 2
        foreach ($f in $fallbackFiles) { $downloaded.Add($f) }
    }

    return $downloaded
}

function Fetch-AutoSubtitles($cleanTitle, [string]$subLang, [string]$subdlKey = "") {
    $downloaded = New-Object System.Collections.Generic.List[string]
    $resolvedId = $null
    $resolvedName = $null
    $resolvedRawName = $null
    $resolvedType = $null

    if ([string]::IsNullOrWhiteSpace($cleanTitle.Query)) {
        return [PSCustomObject]@{ Files = $downloaded; ImdbId = $null; Name = $null; Type = $null }
    }

    $enc = [System.Uri]::EscapeDataString($cleanTitle.Query)
    $preferSeries = ($cleanTitle.Season -gt 0 -or $cleanTitle.Episode -gt 0)

    # 1) Primary (typo-tolerant!): IMDb Suggestion API
    try {
        $imdbUrl = "https://v3.sg.media-imdb.com/suggestion/x/$enc.json"
        $imdbResp = Invoke-RestMethod -Uri $imdbUrl -TimeoutSec 6 -ErrorAction Stop
        $items = @($imdbResp.d | Where-Object { $_.id -match '^tt\d+$' })
        if ($items.Count -gt 0) {
            $candidate = $null
            if ($cleanTitle.Year) {
                $candidate = $items | Where-Object { "$($_.y)" -eq "$($cleanTitle.Year)" } | Select-Object -First 1
            }
            if (-not $candidate -and $preferSeries) {
                $candidate = $items | Where-Object { "$($_.qid)" -match '^(tvSeries|tvMiniSeries|tvEpisode)$' } | Select-Object -First 1
            }
            if (-not $candidate) {
                $candidate = $items | Select-Object -First 1
            }
            if ($candidate) {
                $resolvedId = $candidate.id
                $resolvedRawName = "$($candidate.l)"
                $resolvedName = if ($candidate.y) { "$($candidate.l) ($($candidate.y))" } else { "$($candidate.l)" }
                $resolvedType = if ("$($candidate.qid)" -match '^(tvSeries|tvMiniSeries|tvEpisode)$') { "series" } else { "movie" }
                Write-Log "IMDb fuzzy match [$resolvedType]: $resolvedId | $resolvedName"
            }
        }
    } catch {
        Write-Log "IMDb suggestion lookup failed: $($_.Exception.Message)"
    }

    # 2) Fallback: Cinemeta
    if (-not $resolvedId) {
        $types = if ($preferSeries) { @("series", "movie") } else { @("movie", "series") }
        foreach ($type in $types) {
            try {
                $metaUrl = "https://v3-cinemeta.strem.io/catalog/$type/top/search=$enc.json"
                $resp = Invoke-RestMethod -Uri $metaUrl -TimeoutSec 6 -ErrorAction Stop
                if ($resp.metas -and $resp.metas.Count -gt 0) {
                    $candidate = $null
                    if ($cleanTitle.Year) {
                        $candidate = $resp.metas | Where-Object { "$($_.releaseInfo)" -match "\b$([regex]::Escape($cleanTitle.Year))\b" } | Select-Object -First 1
                    }
                    if (-not $candidate) {
                        $candidate = $resp.metas | Select-Object -First 1
                    }
                    if ($candidate -and $candidate.id) {
                        $resolvedId = $candidate.id
                        $resolvedRawName = "$($candidate.name)"
                        $resolvedName = "$($candidate.name) ($($candidate.releaseInfo))"
                        $resolvedType = $type
                        Write-Log "Cinemeta match [$resolvedType]: $resolvedId | $resolvedName"
                        break
                    }
                }
            } catch {
                Write-Log "Cinemeta lookup failed ($type): $($_.Exception.Message)"
            }
        }
    }

    if (-not $resolvedId) {
        Write-Log "No title match found for '$($cleanTitle.Query)'."
        return [PSCustomObject]@{ Files = $downloaded; ImdbId = $null; Name = $null; Type = $null }
    }

    $downloaded = Fetch-SubsByImdbId -imdbId $resolvedId -mediaType $resolvedType -season $cleanTitle.Season -episode $cleanTitle.Episode -subLang $subLang -showName $resolvedRawName -subdlKey $subdlKey

    return [PSCustomObject]@{ Files = $downloaded; ImdbId = $resolvedId; Name = $resolvedName; Type = $resolvedType }
}

function Map-Slang([string]$lang) {
    $map = @{
        "dual" = "bn,ben,bangla,bengali,en,eng,english"
        "ben"  = "bn,ben,bangla,bengali,en,eng,english"
        "eng"  = "en,eng,english"
        "hin"  = "hi,hin,hindi"
        "spa"  = "es,spa,spanish"
        "ara"  = "ar,ara,arabic"
        "jpn"  = "ja,jpn,japanese"
        "kor"  = "ko,kor,korean"
        "fre"  = "fr,fra,fre,french"
    }
    $k = if ($lang) { $lang.Trim().ToLower() } else { "dual" }
    if ($map.ContainsKey($k)) { return $map[$k] }
    return "bn,ben,bangla,bengali,en,eng,english"
}

function Escape-ArgValue([string]$val) {
    if ($null -eq $val) { return "" }
    return ($val -replace '"', '\"')
}

# --- Start ---
if (-not $DryRun) {
    try { Set-Content -Path $LogFile -Value "" -Encoding UTF8 } catch {}
}
Cleanup-OldSubtitles
Write-Log "Received URI length: $($Uri.Length)"

if ([string]::IsNullOrWhiteSpace($Uri)) {
    Write-Log "ERROR: Empty URI received."
    exit 1
}

try {
    if ($Uri -match '[?&]d=([^&#]+)') {
        $dParam = [System.Uri]::UnescapeDataString($matches[1]).Trim().TrimEnd('/')
    } else {
        throw "Missing 'd' query parameter in URI."
    }

    $jsonStr = Decode-Base64Url $dParam
    $payload = $jsonStr | ConvertFrom-Json
} catch {
    Write-Log "ERROR decoding payload: $($_.Exception.Message)"
    exit 1
}

$videoUrl = if ($payload.url) { "$($payload.url)".Trim() } else { "" }
if ([string]::IsNullOrWhiteSpace($videoUrl)) {
    Write-Log "ERROR: Payload missing video url."
    exit 1
}

$referer      = if ($payload.referer)      { "$($payload.referer)".Trim() } else { "" }
$origin       = if ($payload.origin)       { "$($payload.origin)".Trim()  } else { "" }
if (-not $origin -and $referer) {
    $origin = Get-OriginFromUrl $referer
}
$rawTitle     = if ($payload.title)        { "$($payload.title)".Trim() } else { "" }
$subUrl       = if ($payload.subUrl)       { "$($payload.subUrl)".Trim() } else { "" }
$subLang      = if ($payload.subLang)      { "$($payload.subLang)".Trim().ToLower() } else { "dual" }
$autoSub      = if ($null -ne $payload.autoSub) { [bool]$payload.autoSub } else { $true }
$player       = if ($payload.player)       { "$($payload.player)".Trim().ToLower() } else { "mpv" }
$imdbId       = if ($payload.imdbId)       { "$($payload.imdbId)".Trim() } else { "" }
$imdbType     = if ($payload.imdbType)     { "$($payload.imdbType)".Trim().ToLower() } else { "movie" }
$chosenSubUrl = if ($payload.chosenSubUrl) { "$($payload.chosenSubUrl)".Trim() } else { "" }
$subdlKey     = if ($payload.subdlKey)     { "$($payload.subdlKey)".Trim() } else { "" } # NEVER log this

$cleanTitle = Clean-MediaTitle -rawTitle $rawTitle -seasonIn $payload.season -episodeIn $payload.episode

Write-Log "Decoded URL: $videoUrl"
Write-Log "Referer: $referer | Origin: $origin"
Write-Log "Player: $player | AutoSub: $autoSub | Lang: $subLang | SubDL key present: $([bool]$subdlKey)"
Write-Log "Cleaned Title: '$($cleanTitle.Query)' | Year: $($cleanTitle.Year) | S$($cleanTitle.Season)E$($cleanTitle.Episode)"
if ($imdbId)       { Write-Log "Override IMDB: $imdbId ($imdbType)" }
if ($chosenSubUrl) { Write-Log "Override chosenSubUrl: $chosenSubUrl" }
if ($subUrl)       { Write-Log "Captured Site Sub URL: $subUrl" }

$subFiles = New-Object System.Collections.Generic.List[string]
$subResult = $null
$subMode = "none"

if ($chosenSubUrl) {
    $subMode = "chosenSubUrl"
    Write-Log "Using chosenSubUrl override (skipping title & auto-search)."
    $chosenFile = Join-Path $SubDir "sub_chosen.srt"
    if (Download-SubtitleFile -url $chosenSubUrl -destPath $chosenFile) {
        $subFiles.Add($chosenFile)
    } else {
        Write-Log "Download failed; falling back to direct URL."
        $subFiles.Add($chosenSubUrl)
    }
    $subResult = [PSCustomObject]@{ Files = $subFiles; ImdbId = $(if ($imdbId) { $imdbId } else { $null }); Name = $null; Type = $imdbType }
} elseif ($autoSub -and $imdbId) {
    $subMode = "imdbId"
    Write-Log "Using exact IMDB ID override '$imdbId' [$imdbType] (skipping title search)."
    $fetched = Fetch-SubsByImdbId -imdbId $imdbId -mediaType $imdbType -season $cleanTitle.Season -episode $cleanTitle.Episode -subLang $subLang -showName $cleanTitle.Query -subdlKey $subdlKey
    foreach ($f in $fetched) {
        $subFiles.Add($f)
    }
    $subResult = [PSCustomObject]@{ Files = $subFiles; ImdbId = $imdbId; Name = $null; Type = $imdbType }
} elseif ($autoSub -and -not [string]::IsNullOrWhiteSpace($cleanTitle.Query)) {
    $subMode = "auto"
    $subResult = Fetch-AutoSubtitles -cleanTitle $cleanTitle -subLang $subLang -subdlKey $subdlKey
    foreach ($f in $subResult.Files) {
        $subFiles.Add($f)
    }
}

$slangValue = Map-Slang $subLang

if ($player -eq "potplayer") {
    if (-not (Test-Path $PotPlayerPath)) {
        Write-Log "ERROR: PotPlayer not found at $PotPlayerPath"
        exit 1
    }

    $potArgs = New-Object System.Collections.Generic.List[string]
    $potArgs.Add("`"$(Escape-ArgValue $videoUrl)`"")
    $potArgs.Add("/user_agent=`"$(Escape-ArgValue $DefaultUA)`"")

    if ($referer) {
        $potArgs.Add("/referer=`"$(Escape-ArgValue $referer)`"")
    }
    if ($origin) {
        $potArgs.Add("/headers=`"Origin: $(Escape-ArgValue $origin)`"")
    }

    $potSub = if ($subFiles.Count -gt 0) { $subFiles[0] } elseif ($subUrl) { $subUrl } else { "" }
    if ($potSub) {
        $potArgs.Add("/sub=`"$(Escape-ArgValue $potSub)`"")
    }

    $potArgString = $potArgs -join " "
    Write-Log "Final PotPlayer command (direct): `"$PotPlayerPath`" $potArgString"

    if ($DryRun) {
        Write-Output "DRYRUN OK | Player: potplayer (direct) | Sub passed: $([bool]$potSub) | Total subs downloaded: $($subFiles.Count)"
        exit 0
    }

    try {
        Start-Process -FilePath $PotPlayerPath -ArgumentList $potArgString | Out-Null
        Write-Log "Launched PotPlayer directly."
    } catch {
        Write-Log "ERROR launching PotPlayer: $($_.Exception.Message)"
        exit 1
    }
    exit 0
}

# Default: mpv
$mpvPath = Find-Mpv
if (-not $mpvPath) {
    Write-Log "ERROR: mpv.exe not found."
    exit 1
}

$mpvArgs = New-Object System.Collections.Generic.List[string]
$mpvArgs.Add("--force-window=yes")
$mpvArgs.Add("--keep-open=yes")
$mpvArgs.Add("--hwdec=auto-safe")
$mpvArgs.Add("--cache=yes")
$mpvArgs.Add("--demuxer-max-bytes=150MiB")
$mpvArgs.Add("--demuxer-max-back-bytes=50MiB")
$mpvArgs.Add("--user-agent=`"$(Escape-ArgValue $DefaultUA)`"")

if ($referer) {
    $mpvArgs.Add("--referrer=`"$(Escape-ArgValue $referer)`"")
}
if ($origin) {
    $mpvArgs.Add("--http-header-fields=`"Origin: $(Escape-ArgValue $origin)`"")
}

$mpvArgs.Add("--alang=en,eng,english")
$mpvArgs.Add("--slang=$slangValue")
$mpvArgs.Add("--sub-font=`"Kalpurush`"")
$mpvArgs.Add("--sub-codepage=utf8")
$mpvArgs.Add("--sub-visibility=yes")
$mpvArgs.Add("--sub-auto=fuzzy")

$displayTitle = if ($subResult -and $subResult.Name) { $subResult.Name } elseif ($cleanTitle.Query) { $cleanTitle.Query } else { $rawTitle }
if ($displayTitle) {
    $mpvArgs.Add("--force-media-title=`"$(Escape-ArgValue $displayTitle)`"")
}

foreach ($sf in $subFiles) {
    $mpvArgs.Add("--sub-file=`"$(Escape-ArgValue $sf)`"")
}
if ($subUrl) {
    $mpvArgs.Add("--sub-file=`"$(Escape-ArgValue $subUrl)`"")
}

$mpvArgs.Add("`"$(Escape-ArgValue $videoUrl)`"")

$argString = $mpvArgs -join " "
Write-Log "Final mpv command: `"$mpvPath`" $argString"

if ($DryRun) {
    Write-Output "DRYRUN OK | Mode: $subMode | Lang: $subLang | IMDB: $($subResult.ImdbId) | Subs downloaded: $($subFiles.Count)"
    exit 0
}

try {
    Start-Process -FilePath $mpvPath -ArgumentList $argString | Out-Null
    Write-Log "Launched mpv successfully."
} catch {
    Write-Log "ERROR launching mpv: $($_.Exception.Message)"
    exit 1
}
