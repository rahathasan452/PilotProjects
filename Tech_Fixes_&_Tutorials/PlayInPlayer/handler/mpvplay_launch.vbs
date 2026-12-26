Option Explicit
Dim WshShell, fso, scriptDir, psScript, uriArg, cmd
Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = scriptDir & "\mpvplay_handler.ps1"

If WScript.Arguments.Count > 0 Then
    uriArg = WScript.Arguments(0)
    cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & psScript & """ -Uri """ & Replace(uriArg, """", """""") & """"
    WshShell.Run cmd, 0, False
End If
