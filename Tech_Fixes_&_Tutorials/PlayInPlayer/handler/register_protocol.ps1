$ErrorActionPreference = "Stop"

$HandlerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VbsPath    = Join-Path $HandlerDir "mpvplay_launch.vbs"

if (-not (Test-Path $VbsPath)) {
    throw "Launcher VBS not found at: $VbsPath"
}

$BaseKey = "HKCU:\Software\Classes\mpvplay"
$CmdKey  = Join-Path $BaseKey "shell\open\command"

New-Item -Path $BaseKey -Force | Out-Null
Set-ItemProperty -Path $BaseKey -Name "(Default)" -Value "URL:mpvplay Protocol"
New-ItemProperty -Path $BaseKey -Name "URL Protocol" -Value "" -PropertyType String -Force | Out-Null

New-Item -Path $CmdKey -Force | Out-Null
$CommandValue = "wscript.exe //B //NoLogo `"$VbsPath`" `"%1`""
Set-ItemProperty -Path $CmdKey -Name "(Default)" -Value $CommandValue

Write-Output "Registered mpvplay:// protocol successfully!"
Write-Output "Key:     $BaseKey"
Write-Output "Command: $CommandValue"
