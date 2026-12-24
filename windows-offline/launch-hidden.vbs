Option Explicit

Dim shell, fso, scriptDir, psScript, ps64, ps32, psExe, probeCmd, rc

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(scriptDir, "start-offline.ps1")

If Not fso.FileExists(psScript) Then
  MsgBox "Could not find start-offline.ps1 next to this launcher.", 16, "LabHR"
  WScript.Quit 1
End If

ps64 = shell.ExpandEnvironmentStrings("%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe")
ps32 = shell.ExpandEnvironmentStrings("%SystemRoot%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe")
psExe = "powershell.exe"

probeCmd = " -NoProfile -ExecutionPolicy Bypass -Command ""$e = New-Object System.Data.OleDb.OleDbEnumerator; if ($e.GetElements() | Where-Object { $_.SOURCES_NAME -like 'Microsoft.ACE.OLEDB.*' }) { exit 0 } else { exit 1 }"""

If fso.FileExists(ps64) Then
  rc = shell.Run("""" & ps64 & """" & probeCmd, 0, True)
  If rc = 0 Then
    psExe = ps64
  ElseIf fso.FileExists(ps32) Then
    rc = shell.Run("""" & ps32 & """" & probeCmd, 0, True)
    If rc = 0 Then
      psExe = ps32
    End If
  End If
End If

' Launch the local Access bridge silently (0 = hidden, False = do not block)
shell.Run """" & psExe & """ -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & psScript & """", 0, False
