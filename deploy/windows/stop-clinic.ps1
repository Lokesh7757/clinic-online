<#
.SYNOPSIS
  Gracefully stops the local Clinic Management System process recorded in clinic-app.pid.
#>
[CmdletBinding()]
param(
  [string]$DataRoot = "C:\ProgramData\ClinicManagement"
)

$pidFile = Join-Path $DataRoot "logs\clinic-app.pid"
if (-not (Test-Path $pidFile)) {
  Write-Host "No active clinic-app.pid found."
  exit 0
}

$appPid = (Get-Content $pidFile -Raw).Trim()
if ($appPid -match "^\d+$") {
  $proc = Get-Process -Id ([int]$appPid) -ErrorAction SilentlyContinue
  if ($proc) {
    Write-Host "Stopping Clinic Management process PID $appPid ..."
    Stop-Process -Id ([int]$appPid) -Force
  }
}
Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
Write-Host "Clinic Management stopped."
