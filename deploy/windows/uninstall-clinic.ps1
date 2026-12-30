<#
.SYNOPSIS
  Uninstalls application binaries and startup shortcuts ONLY.
  EXPLICITLY preserves all patient data, attachments, backups, logs, and config in C:\ProgramData\ClinicManagement\.
#>
[CmdletBinding()]
param(
  [string]$InstallDir = "C:\Program Files\ClinicManagement\app",
  [string]$DataRoot   = "C:\ProgramData\ClinicManagement"
)

$ErrorActionPreference = "Stop"

Write-Host "== Clinic Management System Uninstaller ==" -ForegroundColor Yellow

# Stop running app if present
$stopScript = Join-Path $InstallDir "deploy\windows\stop-clinic.ps1"
if (Test-Path $stopScript) {
  & powershell.exe -ExecutionPolicy Bypass -File $stopScript
}

# Remove desktop shortcut
$shortcutPath = Join-Path ([Environment]::GetFolderPath("CommonDesktopDirectory")) "Clinic Management.lnk"
if (Test-Path $shortcutPath) {
  Remove-Item $shortcutPath -Force
  Write-Host "Removed shortcut: $shortcutPath"
}

# Remove application binaries only
if (Test-Path $InstallDir) {
  Remove-Item $InstallDir -Recurse -Force
  Write-Host "Removed application binaries: $InstallDir"
}

Write-Host "PRESERVED: All patient records, attachments, backups, logs, and configuration in '$DataRoot' were NOT deleted." -ForegroundColor Green
Write-Host "To remove patient data, follow a separately authorized clinic data-retention procedure."
