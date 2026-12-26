<#
.SYNOPSIS
  Non-destructive Phase 7 deployment readiness checker for Windows 10/11 (64-bit).
  Checks Node.js, SQL Server Express, sqlcmd, Inno Setup, ProgramData directories,
  bundled WOFF2 Indic fonts, and reports exact pass/pending status without modifying data.
#>
[CmdletBinding()]
param(
  [string]$DataRoot = "C:\ProgramData\ClinicManagement",
  [string]$RepoRoot = (Get-Location).Path
)

$ErrorActionPreference = "Stop"

$nodeVersion = (node -v 2>$null)
$sqlCmdPresent = [bool](Get-Command sqlcmd -ErrorAction SilentlyContinue)
$sqlService = Get-Service -Name "MSSQL`$SQLEXPRESS" -ErrorAction SilentlyContinue
$innoPresent = [bool](
  (Get-Command ISCC -ErrorAction SilentlyContinue) -or
  (Test-Path "C:\Program Files (x86)\Inno Setup 6\ISCC.exe") -or
  (Test-Path "C:\Program Files\Inno Setup 6\ISCC.exe")
)

$requiredSubdirs = @("data", "attachments", "backups", "logs", "config")
$subdirStatus = [ordered]@{}
foreach ($sub in $requiredSubdirs) {
  $subdirStatus[$sub] = Test-Path (Join-Path $DataRoot $sub)
}

$fontsDir = Join-Path $RepoRoot "public\fonts"
$woff2Files = @(Get-ChildItem -Path $fontsDir -Filter "*.woff2" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name)

$report = [ordered]@{
  checkedAtUtc = (Get-Date).ToUniversalTime().ToString("o")
  nodeVersion = $nodeVersion
  sqlCmdInstalled = $sqlCmdPresent
  sqlServerExpressService = if ($sqlService) { "$($sqlService.Status)" } else { "NOT_INSTALLED" }
  innoSetupInstalled = $innoPresent
  programDataRootExists = (Test-Path $DataRoot)
  programDataSubdirs = $subdirStatus
  bundledWoff2Fonts = $woff2Files
  bundledWoff2Count = $woff2Files.Count
}

$report | ConvertTo-Json -Depth 4
