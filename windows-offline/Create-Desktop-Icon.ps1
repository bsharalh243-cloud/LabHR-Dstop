$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$appRoot = Split-Path -Parent $scriptDir
if ((Test-Path (Join-Path $scriptDir 'web-app\index.html')) -or -not (Test-Path (Join-Path $appRoot 'dist\index.html'))) {
  $appRoot = $scriptDir
}

$icoPath = Join-Path $scriptDir 'lab-hr.ico'
$vbsPath = Join-Path $scriptDir 'launch-hidden.vbs'
$psScript = Join-Path $scriptDir 'start-offline.ps1'
$exePath = Join-Path $appRoot 'LabHR.exe'
$arabicAppName = -join ([char[]]@(0x0646,0x0638,0x0627,0x0645,0x0020,0x0634,0x0624,0x0648,0x0646,0x0020,0x0623,0x0641,0x0631,0x0627,0x062F,0x0020,0x0627,0x0644,0x0645,0x0639,0x0645,0x0644))

if (-not (Test-Path $psScript)) {
  Write-Host '[ERROR] start-offline.ps1 not found.' -ForegroundColor Red
  exit 1
}

# 1. Build a native zero-console Windows executable (LabHR.exe) using built-in .NET csc.exe
$exeBuilt = $false
$cscCandidates = @(
  "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
  "$env:SystemRoot\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)
$cscExe = $cscCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($cscExe) {
  $csSource = @'
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class LabHRLauncher
{
    [STAThread]
    static void Main()
    {
        try
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            string psScript = Path.Combine(exeDir, "windows-offline", "start-offline.ps1");
            if (!File.Exists(psScript))
            {
                psScript = Path.Combine(exeDir, "start-offline.ps1");
            }
            if (!File.Exists(psScript))
            {
                MessageBox.Show("Could not find windows-offline\\start-offline.ps1 next to LabHR.exe.", "LabHR", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            string winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            string ps64 = Path.Combine(winDir, @"System32\WindowsPowerShell\v1.0\powershell.exe");
            string ps32 = Path.Combine(winDir, @"SysWOW64\WindowsPowerShell\v1.0\powershell.exe");
            string psExe = ChooseBestPowerShell(ps64, ps32);

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = psExe;
            psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + psScript + "\"";
            psi.WorkingDirectory = Path.GetDirectoryName(psScript);
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            Process.Start(psi);
        }
        catch (Exception ex)
        {
            MessageBox.Show("Failed to launch LabHR:\n" + ex.Message, "LabHR", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static bool HasAceProvider(string psPath)
    {
        if (!File.Exists(psPath)) return false;
        try
        {
            ProcessStartInfo probe = new ProcessStartInfo();
            probe.FileName = psPath;
            probe.Arguments = "-NoProfile -ExecutionPolicy Bypass -Command \"$e = New-Object System.Data.OleDb.OleDbEnumerator; if ($e.GetElements() | Where-Object { $_.SOURCES_NAME -like 'Microsoft.ACE.OLEDB.*' }) { exit 0 } else { exit 1 }\"";
            probe.UseShellExecute = false;
            probe.CreateNoWindow = true;
            probe.WindowStyle = ProcessWindowStyle.Hidden;
            using (Process p = Process.Start(probe))
            {
                p.WaitForExit(8000);
                return p.HasExited && p.ExitCode == 0;
            }
        }
        catch
        {
            return false;
        }
    }

    static string ChooseBestPowerShell(string ps64, string ps32)
    {
        if (HasAceProvider(ps64)) return ps64;
        if (HasAceProvider(ps32)) return ps32;
        return File.Exists(ps64) ? ps64 : "powershell.exe";
    }
}
'@

  $tempCs = Join-Path $env:TEMP 'LabHRLauncher.cs'
  [System.IO.File]::WriteAllText($tempCs, $csSource, [System.Text.Encoding]::UTF8)

  $cscArgs = @('/nologo', '/target:winexe', "/out:$exePath", '/r:System.Windows.Forms.dll')
  if (Test-Path $icoPath) {
    $cscArgs += "/win32icon:$icoPath"
  }
  $cscArgs += $tempCs

  try {
    & $cscExe $cscArgs | Out-Null
    $exeBuilt = (Test-Path $exePath)
  } catch {
    $exeBuilt = $false
  } finally {
    Remove-Item -Path $tempCs -Force -ErrorAction SilentlyContinue
  }
}

# 2. Create Desktop Shortcut (.lnk) with Arabic name and custom icon
$desktopDir = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktopDir "$arabicAppName.lnk"
$wsh = New-Object -ComObject WScript.Shell
$lnk = $wsh.CreateShortcut($shortcutPath)

if ($exeBuilt) {
  $lnk.TargetPath = $exePath
  $lnk.WorkingDirectory = $appRoot
  $lnk.IconLocation = "$exePath,0"
} else {
  $lnk.TargetPath = "$env:SystemRoot\System32\wscript.exe"
  $lnk.Arguments = "`"$vbsPath`""
  $lnk.WorkingDirectory = $scriptDir
  if (Test-Path $icoPath) {
    $lnk.IconLocation = "$icoPath,0"
  }
}
$lnk.Description = 'LabHR - Offline Microsoft Access System'
$lnk.Save()

Write-Host '================================================================' -ForegroundColor Cyan
if ($exeBuilt) {
  Write-Host "  [OK] Built native launcher : $exePath" -ForegroundColor Green
}
Write-Host "  [OK] Desktop icon created  : $shortcutPath" -ForegroundColor Green
Write-Host '  You can now double-click the desktop icon (or pin LabHR.exe' -ForegroundColor White
Write-Host '  to your Taskbar) with NO .bat window!' -ForegroundColor White
Write-Host '================================================================' -ForegroundColor Cyan
