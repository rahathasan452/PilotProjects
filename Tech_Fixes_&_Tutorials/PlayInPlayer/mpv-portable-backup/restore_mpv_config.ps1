$ErrorActionPreference = "Stop"

$BackupDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TargetDir = Join-Path $env:APPDATA "mpv"

foreach ($sub in @("", "scripts", "script-opts", "fonts")) {
    $d = if ($sub) { Join-Path $TargetDir $sub } else { $TargetDir }
    if (-not (Test-Path $d)) {
        New-Item -ItemType Directory -Path $d -Force | Out-Null
    }
}

$items = @(
    "mpv.conf",
    "input.conf",
    "script-opts\thumbfast.conf",
    "scripts\quality_switcher.lua",
    "scripts\modernz.lua",
    "scripts\thumbfast.lua",
    "scripts\sponsorblock_minimal.lua",
    "fonts\modernz-icons.ttf"
)

foreach ($rel in $items) {
    $src = Join-Path $BackupDir $rel
    $dst = Join-Path $TargetDir $rel
    if (-not (Test-Path $src)) {
        Write-Warning "Missing in backup: $src"
        continue
    }
    $dstParent = Split-Path -Parent $dst
    if (-not (Test-Path $dstParent)) {
        New-Item -ItemType Directory -Path $dstParent -Force | Out-Null
    }
    Copy-Item -Path $src -Destination $dst -Force
    Write-Output "RESTORED: $rel"
}

Write-Output "`nDone! mpv config restored to: $TargetDir"
Write-Output "Tip: Make sure 'Kalpurush' font is installed on this PC for Bangla subtitle shaping."
