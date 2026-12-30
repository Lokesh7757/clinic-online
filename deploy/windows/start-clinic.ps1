<#
.SYNOPSIS
  Starts the local Clinic Management System after checking environment, SQL Server availability,
  and filesystem permissions. Refuses to silently fall back to MongoDB or SQLite.
#>
[CmdletBinding()]
param(
  [string]$InstallDir = (Get-Location).Path,
  [string]$DataRoot   = "C:\ProgramData\ClinicManagement",
  [int]$Port          = 3000
)

$ErrorActionPreference = "Stop"
$envFile = Join-Path $DataRoot "config\.env.production"
$pidFile = Join-Path $DataRoot "logs\clinic-app.pid"

if (-not (Test-Path $envFile)) {
  throw "Missing production config at '$envFile'. Run install-clinic.ps1 first."
}

# Check writable ProgramData subdirs
foreach ($sub in @("data", "attachments", "backups", "logs")) {
  $p = Join-Path $DataRoot $sub
  if (-not (Test-Path $p)) {
    throw "Required data directory missing: $p"
  }
}

# Check SQL Server Express service status (informational gate — never switches databases)
$sqlService = Get-Service -Name "MSSQL`$SQLEXPRESS" -ErrorAction SilentlyContinue
if (-not $sqlService) {
  Write-Warning "SQL Server Express service (MSSQL`$SQLEXPRESS) is not installed. The app will report /api/health/database as unavailable."
} elseif ($sqlService.Status -ne "Running") {
  Write-Warning "SQL Server Express service is currently $($sqlService.Status). Start it before clinical operations."
}

# Load env vars from config file without echoing secrets
Get-Content $envFile | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
    $idx = $line.IndexOf("=")
    $k = $line.Substring(0, $idx).Trim()
    $v = $line.Substring($idx + 1).Trim()
    [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
  }
}

$bindHost = if ($env:LAN_MODE_ENABLED -eq "true") { "0.0.0.0" } else { "127.0.0.1" }
Write-Host "Starting Clinic Management System on http://${bindHost}:$Port ..." -ForegroundColor Cyan

Push-Location $InstallDir
try {
  $proc = Start-Process -FilePath "npm.cmd" -ArgumentList @("run", "start", "--", "-H", $bindHost, "-p", "$Port") -PassThru -NoNewWindow
  Set-Content -Path $pidFile -Value "$($proc.Id)" -Encoding ASCII
  Write-Host "Server PID: $($proc.Id). Health check: http://127.0.0.1:$Port/api/health" -ForegroundColor Green
  $proc.WaitForExit()
} finally {
  if (Test-Path $pidFile) { Remove-Item $pidFile -Force -ErrorAction SilentlyContinue }
  Pop-Location
}
