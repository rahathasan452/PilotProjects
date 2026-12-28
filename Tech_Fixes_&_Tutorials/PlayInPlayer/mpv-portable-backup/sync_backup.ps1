$ErrorActionPreference = "Stop"

$BackupDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SourceDir = Join-Path $env:APPDATA "mpv"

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
    $src = Join-Path $SourceDir $rel
    $dst = Join-Path $BackupDir $rel
    if (-not (Test-Path $src)) {
        throw "Missing live mpv file: $src"
    }
    $dstParent = Split-Path -Parent $dst
    if (-not (Test-Path $dstParent)) {
        New-Item -ItemType Directory -Path $dstParent -Force | Out-Null
    }
    Copy-Item -Path $src -Destination $dst -Force
    Write-Output "SYNCED: $rel ($((Get-Item $dst).Length) bytes)"
}

Write-Output "`nBackup updated at: $BackupDir"
