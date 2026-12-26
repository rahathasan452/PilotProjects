Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

[System.Windows.Forms.Application]::EnableVisualStyles()

$PotPlayerPath = "D:\Installed Software\PotPlayer\PotPlayerMini64.exe"
$DefaultUA     = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

function Find-Mpv {
    $cmd = Get-Command "mpv" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($p in @(
        "C:\Program Files\MPV Player\mpv.exe",
        "C:\Program Files\mpv\mpv.exe",
        "C:\Program Files (x86)\mpv\mpv.exe",
        "$env:LOCALAPPDATA\Programs\mpv\mpv.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\mpv.exe"
    )) {
        if (Test-Path $p) { return $p }
    }
    $wingetPkg = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "mpv.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($wingetPkg) { return $wingetPkg.FullName }
    return $null
}

function Find-Streamlink {
    $cmd = Get-Command "streamlink" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($p in @(
        "C:\Program Files\Streamlink\bin\streamlink.exe",
        "C:\Program Files (x86)\Streamlink\bin\streamlink.exe",
        "$env:LOCALAPPDATA\Programs\Streamlink\bin\streamlink.exe"
    )) {
        if (Test-Path $p) { return $p }
    }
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

# Form
$form = New-Object System.Windows.Forms.Form
$form.Text = "Play in mpv / PotPlayer (CloudStream-style)"
$form.Size = New-Object System.Drawing.Size(575, 370)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
$form.BackColor = [System.Drawing.Color]::FromArgb(245, 246, 248)

# Video URL label + box + paste
$lblUrl = New-Object System.Windows.Forms.Label
$lblUrl.Text = "Video / .m3u8 URL:"
$lblUrl.Location = New-Object System.Drawing.Point(20, 18)
$lblUrl.AutoSize = $true
$form.Controls.Add($lblUrl)

$txtUrl = New-Object System.Windows.Forms.TextBox
$txtUrl.Location = New-Object System.Drawing.Point(20, 42)
$txtUrl.Size = New-Object System.Drawing.Size(440, 26)
$form.Controls.Add($txtUrl)

$btnPasteUrl = New-Object System.Windows.Forms.Button
$btnPasteUrl.Text = "Paste"
$btnPasteUrl.Location = New-Object System.Drawing.Point(468, 41)
$btnPasteUrl.Size = New-Object System.Drawing.Size(70, 27)
$btnPasteUrl.Add_Click({
    $clip = [System.Windows.Forms.Clipboard]::GetText()
    if ($clip) { $txtUrl.Text = $clip.Trim() }
})
$form.Controls.Add($btnPasteUrl)

# Referer label + box + paste
$lblRef = New-Object System.Windows.Forms.Label
$lblRef.Text = "Website URL (Referer / Origin - fixes 403 errors):"
$lblRef.Location = New-Object System.Drawing.Point(20, 82)
$lblRef.AutoSize = $true
$form.Controls.Add($lblRef)

$txtRef = New-Object System.Windows.Forms.TextBox
$txtRef.Location = New-Object System.Drawing.Point(20, 106)
$txtRef.Size = New-Object System.Drawing.Size(440, 26)
$form.Controls.Add($txtRef)

$btnPasteRef = New-Object System.Windows.Forms.Button
$btnPasteRef.Text = "Paste"
$btnPasteRef.Location = New-Object System.Drawing.Point(468, 105)
$btnPasteRef.Size = New-Object System.Drawing.Size(70, 27)
$btnPasteRef.Add_Click({
    $clip = [System.Windows.Forms.Clipboard]::GetText()
    if ($clip) { $txtRef.Text = $clip.Trim() }
})
$form.Controls.Add($btnPasteRef)

# Optional Subtitle URL + Find Subs
$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "Subtitle URL (.vtt/.srt - optional, or drag & drop onto mpv):"
$lblSub.Location = New-Object System.Drawing.Point(20, 144)
$lblSub.AutoSize = $true
$form.Controls.Add($lblSub)

$txtSub = New-Object System.Windows.Forms.TextBox
$txtSub.Location = New-Object System.Drawing.Point(20, 168)
$txtSub.Size = New-Object System.Drawing.Size(348, 26)
$form.Controls.Add($txtSub)

$btnPasteSub = New-Object System.Windows.Forms.Button
$btnPasteSub.Text = "Paste"
$btnPasteSub.Location = New-Object System.Drawing.Point(376, 167)
$btnPasteSub.Size = New-Object System.Drawing.Size(64, 27)
$btnPasteSub.Add_Click({
    $clip = [System.Windows.Forms.Clipboard]::GetText()
    if ($clip) { $txtSub.Text = $clip.Trim() }
})
$form.Controls.Add($btnPasteSub)

$btnFindSub = New-Object System.Windows.Forms.Button
$btnFindSub.Text = "Find Subs"
$btnFindSub.Location = New-Object System.Drawing.Point(446, 167)
$btnFindSub.Size = New-Object System.Drawing.Size(92, 27)
$btnFindSub.Add_Click({
    Show-SubtitleFinder
})
$form.Controls.Add($btnFindSub)

function Get-OpenSubLangCode([string]$shortCode) {
    $map = @{
        "en" = "eng"
        "bn" = "ben"
        "hi" = "hin"
        "es" = "spa"
        "ar" = "ara"
        "ja" = "jpn"
        "ko" = "kor"
        "fr" = "fre"
    }
    if ($map.ContainsKey($shortCode)) { return $map[$shortCode] }
    return "eng"
}

function Show-SubtitleFinder {
    $selectedShort = ($cmbSubLang.SelectedItem.ToString().Split(" "))[0]
    $targetLang = Get-OpenSubLangCode $selectedShort

    $dlg = New-Object System.Windows.Forms.Form
    $dlg.Text = "Find Subtitles (In-App - OpenSubtitles)"
    $dlg.Size = New-Object System.Drawing.Size(600, 470)
    $dlg.StartPosition = "CenterParent"
    $dlg.FormBorderStyle = "FixedDialog"
    $dlg.MaximizeBox = $false
    $dlg.MinimizeBox = $false
    $dlg.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
    $dlg.BackColor = [System.Drawing.Color]::FromArgb(245, 246, 248)

    $lblSearch = New-Object System.Windows.Forms.Label
    $lblSearch.Text = "Movie or TV Show Name:"
    $lblSearch.Location = New-Object System.Drawing.Point(16, 14)
    $lblSearch.AutoSize = $true
    $dlg.Controls.Add($lblSearch)

    $txtSearch = New-Object System.Windows.Forms.TextBox
    $txtSearch.Location = New-Object System.Drawing.Point(16, 36)
    $txtSearch.Size = New-Object System.Drawing.Size(448, 26)
    $dlg.Controls.Add($txtSearch)

    $btnSearch = New-Object System.Windows.Forms.Button
    $btnSearch.Text = "Search"
    $btnSearch.Location = New-Object System.Drawing.Point(472, 35)
    $btnSearch.Size = New-Object System.Drawing.Size(96, 27)
    $dlg.Controls.Add($btnSearch)
    $dlg.AcceptButton = $btnSearch

    $lblTitles = New-Object System.Windows.Forms.Label
    $lblTitles.Text = "1. Pick a Movie / Series:"
    $lblTitles.Location = New-Object System.Drawing.Point(16, 72)
    $lblTitles.AutoSize = $true
    $dlg.Controls.Add($lblTitles)

    $lstTitles = New-Object System.Windows.Forms.ListBox
    $lstTitles.Location = New-Object System.Drawing.Point(16, 94)
    $lstTitles.Size = New-Object System.Drawing.Size(552, 108)
    $dlg.Controls.Add($lstTitles)

    $lblSeason = New-Object System.Windows.Forms.Label
    $lblSeason.Text = "Season:"
    $lblSeason.Location = New-Object System.Drawing.Point(16, 210)
    $lblSeason.AutoSize = $true
    $lblSeason.Visible = $false
    $dlg.Controls.Add($lblSeason)

    $numSeason = New-Object System.Windows.Forms.NumericUpDown
    $numSeason.Location = New-Object System.Drawing.Point(70, 208)
    $numSeason.Size = New-Object System.Drawing.Size(55, 25)
    $numSeason.Minimum = 1
    $numSeason.Maximum = 99
    $numSeason.Value = 1
    $numSeason.Visible = $false
    $dlg.Controls.Add($numSeason)

    $lblEp = New-Object System.Windows.Forms.Label
    $lblEp.Text = "Episode:"
    $lblEp.Location = New-Object System.Drawing.Point(138, 210)
    $lblEp.AutoSize = $true
    $lblEp.Visible = $false
    $dlg.Controls.Add($lblEp)

    $numEp = New-Object System.Windows.Forms.NumericUpDown
    $numEp.Location = New-Object System.Drawing.Point(198, 208)
    $numEp.Size = New-Object System.Drawing.Size(55, 25)
    $numEp.Minimum = 1
    $numEp.Maximum = 999
    $numEp.Value = 1
    $numEp.Visible = $false
    $dlg.Controls.Add($numEp)

    $chkAllLang = New-Object System.Windows.Forms.CheckBox
    $chkAllLang.Text = "All languages"
    $chkAllLang.Location = New-Object System.Drawing.Point(272, 209)
    $chkAllLang.AutoSize = $true
    $dlg.Controls.Add($chkAllLang)

    $btnFetchSubs = New-Object System.Windows.Forms.Button
    $btnFetchSubs.Text = "Load Subtitles"
    $btnFetchSubs.Location = New-Object System.Drawing.Point(440, 206)
    $btnFetchSubs.Size = New-Object System.Drawing.Size(128, 28)
    $btnFetchSubs.Enabled = $false
    $dlg.Controls.Add($btnFetchSubs)

    $lblSubs = New-Object System.Windows.Forms.Label
    $lblSubs.Text = "2. Pick a Subtitle:"
    $lblSubs.Location = New-Object System.Drawing.Point(16, 244)
    $lblSubs.AutoSize = $true
    $dlg.Controls.Add($lblSubs)

    $lstSubs = New-Object System.Windows.Forms.ListBox
    $lstSubs.Location = New-Object System.Drawing.Point(16, 266)
    $lstSubs.Size = New-Object System.Drawing.Size(552, 110)
    $dlg.Controls.Add($lstSubs)

    $lblDlgStatus = New-Object System.Windows.Forms.Label
    $lblDlgStatus.Text = "Type a title and press Search."
    $lblDlgStatus.Location = New-Object System.Drawing.Point(16, 388)
    $lblDlgStatus.Size = New-Object System.Drawing.Size(390, 24)
    $lblDlgStatus.ForeColor = [System.Drawing.Color]::FromArgb(70, 70, 70)
    $dlg.Controls.Add($lblDlgStatus)

    $btnUseSub = New-Object System.Windows.Forms.Button
    $btnUseSub.Text = "Use Subtitle"
    $btnUseSub.Location = New-Object System.Drawing.Point(432, 384)
    $btnUseSub.Size = New-Object System.Drawing.Size(136, 32)
    $btnUseSub.BackColor = [System.Drawing.Color]::FromArgb(0, 120, 212)
    $btnUseSub.ForeColor = [System.Drawing.Color]::White
    $btnUseSub.FlatStyle = "Flat"
    $btnUseSub.FlatAppearance.BorderSize = 0
    $btnUseSub.Enabled = $false
    $dlg.Controls.Add($btnUseSub)

    $script:foundTitles = @()
    $script:foundSubs = @()

    $btnSearch.Add_Click({
        $q = $txtSearch.Text.Trim()
        if ([string]::IsNullOrWhiteSpace($q)) { return }
        $enc = [System.Uri]::EscapeDataString($q)
        $lstTitles.Items.Clear()
        $lstSubs.Items.Clear()
        $script:foundTitles = @()
        $script:foundSubs = @()
        $btnFetchSubs.Enabled = $false
        $btnUseSub.Enabled = $false
        $lblDlgStatus.Text = "Searching titles..."
        $dlg.Refresh()

        try {
            $results = @()
            try {
                $m = Invoke-RestMethod -Uri "https://v3-cinemeta.strem.io/catalog/movie/top/search=$enc.json" -TimeoutSec 10
                if ($m.metas) {
                    foreach ($item in ($m.metas | Select-Object -First 8)) {
                        $results += [PSCustomObject]@{ Id = $item.id; Name = $item.name; Year = $item.releaseInfo; Type = "movie" }
                    }
                }
            } catch {}
            try {
                $s = Invoke-RestMethod -Uri "https://v3-cinemeta.strem.io/catalog/series/top/search=$enc.json" -TimeoutSec 10
                if ($s.metas) {
                    foreach ($item in ($s.metas | Select-Object -First 8)) {
                        $results += [PSCustomObject]@{ Id = $item.id; Name = $item.name; Year = $item.releaseInfo; Type = "series" }
                    }
                }
            } catch {}

            $script:foundTitles = $results
            foreach ($r in $results) {
                $tag = if ($r.Type -eq "movie") { "Movie" } else { "Series" }
                $yr = if ($r.Year) { " ($($r.Year))" } else { "" }
                [void]$lstTitles.Items.Add("[$tag] $($r.Name)$yr  -  $($r.Id)")
            }
            $lblDlgStatus.Text = "Found $($results.Count) title(s). Pick one and click Load Subtitles."
        } catch {
            $lblDlgStatus.Text = "Search failed: $($_.Exception.Message)"
        }
    })

    $lstTitles.Add_SelectedIndexChanged({
        $idx = $lstTitles.SelectedIndex
        if ($idx -ge 0 -and $idx -lt $script:foundTitles.Count) {
            $sel = $script:foundTitles[$idx]
            $isSeries = ($sel.Type -eq "series")
            $lblSeason.Visible = $isSeries
            $numSeason.Visible = $isSeries
            $lblEp.Visible = $isSeries
            $numEp.Visible = $isSeries
            $btnFetchSubs.Enabled = $true
        } else {
            $btnFetchSubs.Enabled = $false
        }
    })

    $fetchSubtitles = {
        $idx = $lstTitles.SelectedIndex
        if ($idx -lt 0 -or $idx -ge $script:foundTitles.Count) { return }
        $sel = $script:foundTitles[$idx]
        $lstSubs.Items.Clear()
        $script:foundSubs = @()
        $btnUseSub.Enabled = $false
        $lblDlgStatus.Text = "Fetching subtitles..."
        $dlg.Refresh()

        try {
            if ($sel.Type -eq "series") {
                $subApi = "https://opensubtitles-v3.strem.io/subtitles/series/$($sel.Id):$($numSeason.Value):$($numEp.Value).json"
            } else {
                $subApi = "https://opensubtitles-v3.strem.io/subtitles/movie/$($sel.Id).json"
            }
            $resp = Invoke-RestMethod -Uri $subApi -TimeoutSec 12
            $all = @($resp.subtitles)
            if (-not $chkAllLang.Checked) {
                $filtered = @($all | Where-Object { $_.lang -eq $targetLang })
                if ($filtered.Count -eq 0 -and $all.Count -gt 0) {
                    $lblDlgStatus.Text = "No '$targetLang' subs found ($($all.Count) in other langs). Check 'All languages'."
                    return
                }
                $all = $filtered
            }

            $script:foundSubs = @($all | Select-Object -First 40)
            $i = 1
            foreach ($sub in $script:foundSubs) {
                [void]$lstSubs.Items.Add("$i. [$($sub.lang)]  ID: $($sub.id)")
                $i++
            }
            if ($script:foundSubs.Count -gt 0) {
                $lstSubs.SelectedIndex = 0
                $btnUseSub.Enabled = $true
                $lblDlgStatus.Text = "Showing $($script:foundSubs.Count) subtitle(s). Pick one and click Use Subtitle."
            } else {
                $lblDlgStatus.Text = "No subtitles found for this title."
            }
        } catch {
            $lblDlgStatus.Text = "Failed to load subtitles: $($_.Exception.Message)"
        }
    }

    $btnFetchSubs.Add_Click($fetchSubtitles)
    $lstTitles.Add_DoubleClick($fetchSubtitles)

    $useSelectedSub = {
        $idx = $lstSubs.SelectedIndex
        if ($idx -lt 0 -or $idx -ge $script:foundSubs.Count) { return }
        $sub = $script:foundSubs[$idx]
        $lblDlgStatus.Text = "Downloading subtitle..."
        $dlg.Refresh()
        try {
            $subDir = Join-Path $env:TEMP "PlayInPlayer_subs"
            if (-not (Test-Path $subDir)) { New-Item -ItemType Directory -Path $subDir -Force | Out-Null }
            $outFile = Join-Path $subDir "sub_$($sub.id).srt"
            Invoke-WebRequest -Uri $sub.url -OutFile $outFile -UseBasicParsing -TimeoutSec 15
            $txtSub.Text = $outFile
            $lblStatus.Text = "Subtitle loaded: [$($sub.lang)] sub_$($sub.id).srt"
            $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(16, 124, 16)
            $dlg.Close()
        } catch {
            $txtSub.Text = $sub.url
            $lblStatus.Text = "Using direct subtitle URL (download skipped)."
            $dlg.Close()
        }
    }

    $btnUseSub.Add_Click($useSelectedSub)
    $lstSubs.Add_DoubleClick($useSelectedSub)

    $dlg.Add_Shown({ $txtSearch.Focus() })
    [void]$dlg.ShowDialog($form)
}

# Player selection (mpv & PotPlayer only)
$grpPlayer = New-Object System.Windows.Forms.GroupBox
$grpPlayer.Text = "Player"
$grpPlayer.Location = New-Object System.Drawing.Point(20, 208)
$grpPlayer.Size = New-Object System.Drawing.Size(270, 56)
$form.Controls.Add($grpPlayer)

$rbMpv = New-Object System.Windows.Forms.RadioButton
$rbMpv.Text = "mpv (Best)"
$rbMpv.Location = New-Object System.Drawing.Point(16, 23)
$rbMpv.AutoSize = $true
$rbMpv.Checked = $true
$grpPlayer.Controls.Add($rbMpv)

$rbPot = New-Object System.Windows.Forms.RadioButton
$rbPot.Text = "PotPlayer"
$rbPot.Location = New-Object System.Drawing.Point(145, 23)
$rbPot.AutoSize = $true
$grpPlayer.Controls.Add($rbPot)

# Subtitle language auto-select (for mpv)
$grpSubLang = New-Object System.Windows.Forms.GroupBox
$grpSubLang.Text = "Auto Sub Lang (mpv)"
$grpSubLang.Location = New-Object System.Drawing.Point(306, 208)
$grpSubLang.Size = New-Object System.Drawing.Size(232, 56)
$form.Controls.Add($grpSubLang)

$cmbSubLang = New-Object System.Windows.Forms.ComboBox
$cmbSubLang.DropDownStyle = "DropDownList"
$cmbSubLang.Location = New-Object System.Drawing.Point(14, 21)
$cmbSubLang.Size = New-Object System.Drawing.Size(204, 25)
[void]$cmbSubLang.Items.AddRange(@("en (English)", "bn (Bengali)", "hi (Hindi)", "es (Spanish)", "ar (Arabic)", "ja (Japanese)", "ko (Korean)", "fr (French)"))
$cmbSubLang.SelectedIndex = 0
$grpSubLang.Controls.Add($cmbSubLang)

# User-Agent checkbox
$chkUA = New-Object System.Windows.Forms.CheckBox
$chkUA.Text = "Send Chrome User-Agent header"
$chkUA.Location = New-Object System.Drawing.Point(20, 278)
$chkUA.AutoSize = $true
$chkUA.Checked = $true
$form.Controls.Add($chkUA)

# Play button
$btnPlay = New-Object System.Windows.Forms.Button
$btnPlay.Text = "Play"
$btnPlay.Location = New-Object System.Drawing.Point(393, 273)
$btnPlay.Size = New-Object System.Drawing.Size(145, 38)
$btnPlay.BackColor = [System.Drawing.Color]::FromArgb(0, 120, 212)
$btnPlay.ForeColor = [System.Drawing.Color]::White
$btnPlay.FlatStyle = "Flat"
$btnPlay.FlatAppearance.BorderSize = 0
$btnPlay.Font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($btnPlay)
$form.AcceptButton = $btnPlay

# Status label
$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "mpv = CloudStream-style (full headers, smooth seeking, auto subtitles)."
$lblStatus.Location = New-Object System.Drawing.Point(20, 316)
$lblStatus.Size = New-Object System.Drawing.Size(520, 22)
$lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(70, 70, 70)
$form.Controls.Add($lblStatus)

# Play handler
$btnPlay.Add_Click({
    $videoUrl = $txtUrl.Text.Trim()
    $referer  = $txtRef.Text.Trim()
    $subUrl   = $txtSub.Text.Trim()
    $subLangCode = ($cmbSubLang.SelectedItem.ToString().Split(" "))[0]
    $slangMap = @{
        "en" = "en,eng,english"
        "bn" = "bn,ben,bangla,bengali"
        "hi" = "hi,hin,hindi"
        "es" = "es,spa,spanish"
        "ar" = "ar,ara,arabic"
        "ja" = "ja,jpn,japanese"
        "ko" = "ko,kor,korean"
        "fr" = "fr,fra,fre,french"
    }
    $slangValue = if ($slangMap.ContainsKey($subLangCode)) { $slangMap[$subLangCode] } else { "en,eng,english" }

    if ([string]::IsNullOrWhiteSpace($videoUrl)) {
        [System.Windows.Forms.MessageBox]::Show("Please paste a Video or .m3u8 URL first.", "Missing URL", "OK", "Warning") | Out-Null
        $txtUrl.Focus()
        return
    }

    if (-not [string]::IsNullOrWhiteSpace($referer) -and $referer -notmatch "^https?://") {
        $referer = "https://$referer"
    }

    # --- 1) mpv mode ---
    if ($rbMpv.Checked) {
        $mpvPath = Find-Mpv
        if (-not $mpvPath) {
            [System.Windows.Forms.MessageBox]::Show("mpv was not found.`nRun: winget install shinchiro.mpv", "mpv Not Found", "OK", "Error") | Out-Null
            return
        }

        $mpvArgs = New-Object System.Collections.Generic.List[string]
        $mpvArgs.Add("--force-window=yes")
        $mpvArgs.Add("--keep-open=yes")
        $mpvArgs.Add("--hwdec=auto-safe")
        $mpvArgs.Add("--cache=yes")
        $mpvArgs.Add("--demuxer-max-bytes=150MiB")
        $mpvArgs.Add("--demuxer-max-back-bytes=50MiB")
        $mpvArgs.Add("--alang=en,eng,english")
        $mpvArgs.Add("--slang=$slangValue")
        $mpvArgs.Add("--sub-visibility=yes")
        $mpvArgs.Add("--sub-auto=fuzzy")

        if ($chkUA.Checked) {
            $mpvArgs.Add("--user-agent=`"$DefaultUA`"")
        }
        if (-not [string]::IsNullOrWhiteSpace($referer)) {
            $mpvArgs.Add("--referrer=`"$referer`"")
            $origin = Get-OriginFromUrl $referer
            if ($origin) {
                $mpvArgs.Add("--http-header-fields=`"Origin: $origin`"")
            }
        }
        if (-not [string]::IsNullOrWhiteSpace($subUrl)) {
            $mpvArgs.Add("--sub-file=`"$subUrl`"")
        }
        $mpvArgs.Add("`"$videoUrl`"")

        $lblStatus.Text = "Launching mpv..."
        $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(0, 100, 180)
        $form.Refresh()

        try {
            Start-Process -FilePath $mpvPath -ArgumentList ($mpvArgs -join " ") | Out-Null
            $lblStatus.Text = "Launched mpv! Press J for subtitles, V to toggle, Left/Right to seek."
            $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(16, 124, 16)
        } catch {
            $lblStatus.Text = "Failed to launch mpv: $($_.Exception.Message)"
            $lblStatus.ForeColor = [System.Drawing.Color]::Red
        }
        return
    }

    # --- 2) PotPlayer via Streamlink ---
    if (-not (Test-Path $PotPlayerPath)) {
        [System.Windows.Forms.MessageBox]::Show("PotPlayer was not found at:`n$PotPlayerPath", "Player Not Found", "OK", "Error") | Out-Null
        return
    }

    $streamlink = Find-Streamlink
    if (-not $streamlink) {
        [System.Windows.Forms.MessageBox]::Show("Streamlink is not installed or not found.`nRun: winget install Streamlink.Streamlink", "Streamlink Missing", "OK", "Error") | Out-Null
        return
    }

    $argList = New-Object System.Collections.Generic.List[string]
    $argList.Add("--player")
    $argList.Add("`"$PotPlayerPath`"")
    $argList.Add("--ringbuffer-size")
    $argList.Add("32M")
    $argList.Add("--stream-segment-timeout")
    $argList.Add("15")

    if ($chkUA.Checked) {
        $argList.Add("--http-header")
        $argList.Add("`"User-Agent=$DefaultUA`"")
    }

    if (-not [string]::IsNullOrWhiteSpace($referer)) {
        $argList.Add("--http-header")
        $argList.Add("`"Referer=$referer`"")

        $origin = Get-OriginFromUrl $referer
        if ($origin) {
            $argList.Add("--http-header")
            $argList.Add("`"Origin=$origin`"")
        }
    }

    $argList.Add("`"$videoUrl`"")
    $argList.Add("best")

    $lblStatus.Text = "Launching PotPlayer via Streamlink..."
    $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(0, 100, 180)
    $form.Refresh()

    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = "cmd.exe"
        $cmdLine = "`"$streamlink`" " + ($argList -join " ")
        $psi.Arguments = "/c `"$cmdLine || pause`""
        $psi.UseShellExecute = $true
        $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
        [System.Diagnostics.Process]::Start($psi) | Out-Null

        $lblStatus.Text = "Launched PotPlayer! (Use mpv for smooth seeking & subtitles.)"
        $lblStatus.ForeColor = [System.Drawing.Color]::FromArgb(16, 124, 16)
    } catch {
        $lblStatus.Text = "Failed to launch: $($_.Exception.Message)"
        $lblStatus.ForeColor = [System.Drawing.Color]::Red
        [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, "Launch Error", "OK", "Error") | Out-Null
    }
})

$form.Add_Shown({ $txtUrl.Focus() })
[void]$form.ShowDialog()
