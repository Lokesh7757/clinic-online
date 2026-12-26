<#
.SYNOPSIS
  Creates a verified SQL Server FULL backup (.bak), backs up local attachments,
  writes sanitized backup metadata JSON (NO database credentials), and enforces retention.
  Uses SQL Server BACKUP DATABASE ... WITH CHECKSUM + RESTORE VERIFYONLY.
#>
[CmdletBinding()]
param(
  [string]$ServerInstance    = "localhost\SQLEXPRESS",
  [string]$DatabaseName      = "ClinicProduction",
  [string]$DataRoot          = "C:\ProgramData\ClinicManagement",
  [string]$BackupType        = "SCHEDULED",
  [int]$RetentionDays        = 30,
  [int]$MaxBackupsToRetain   = 30,
  [string]$AppVersion        = "0.1.0",
  [string]$SchemaVersion     = "007"
)

$ErrorActionPreference = "Stop"

$sqlcmd = Get-Command sqlcmd -ErrorAction SilentlyContinue
if (-not $sqlcmd) {
  throw "sqlcmd is not installed. Install SQL Server Express and Command Line Utilities before running live backups."
}

$backupDir = Join-Path $DataRoot "backups"
$attachmentsDir = Join-Path $DataRoot "attachments"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

$timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmssZ")
$backupId = "bkp_${timestamp}"
$bakFile = Join-Path $backupDir "${DatabaseName}_${timestamp}.bak"
$attZip = Join-Path $backupDir "${DatabaseName}_${timestamp}_attachments.zip"
$metaFile = Join-Path $backupDir "${backupId}.metadata.json"

# 1. SQL Server FULL backup with CHECKSUM
$backupSql = "BACKUP DATABASE [$DatabaseName] TO DISK = N'$bakFile' WITH INIT, CHECKSUM, STATS = 10;"
& sqlcmd -S $ServerInstance -E -b -Q $backupSql
if ($LASTEXITCODE -ne 0) { throw "BACKUP DATABASE failed with exit code $LASTEXITCODE" }

# 2. Verify backup immediately using RESTORE VERIFYONLY
$verifySql = "RESTORE VERIFYONLY FROM DISK = N'$bakFile' WITH CHECKSUM;"
& sqlcmd -S $ServerInstance -E -b -Q $verifySql
if ($LASTEXITCODE -ne 0) { throw "RESTORE VERIFYONLY failed with exit code $LASTEXITCODE" }

$bakHash = (Get-FileHash -Path $bakFile -Algorithm SHA256).Hash.ToLowerInvariant()
$sizeBytes = (Get-Item $bakFile).Length

# 3. Backup attachments alongside database
$attachmentsIncluded = $false
if (Test-Path $attachmentsDir) {
  Compress-Archive -Path (Join-Path $attachmentsDir "*") -DestinationPath $attZip -Force -ErrorAction SilentlyContinue
  if (Test-Path $attZip) {
    $attachmentsIncluded = $true
    $sizeBytes += (Get-Item $attZip).Length
  }
}

# 4. Write sanitized metadata (no credentials, no patient records)
$metadata = [ordered]@{
  backupId = $backupId
  createdAtUtc = (Get-Date).ToUniversalTime().ToString("o")
  backupType = $BackupType
  databaseName = $DatabaseName
  schemaVersion = $SchemaVersion
  appVersion = $AppVersion
  databaseBackupFile = (Split-Path $bakFile -Leaf)
  databaseChecksumSha256 = $bakHash
  attachmentsIncluded = $attachmentsIncluded
  attachmentsArchiveFile = if ($attachmentsIncluded) { Split-Path $attZip -Leaf } else { $null }
  configIncluded = $false
  encrypted = $false
  verifiedWithRestoreVerifyOnly = $true
  sizeBytes = $sizeBytes
}
$metadata | ConvertTo-Json -Depth 4 | Set-Content -Path $metaFile -Encoding UTF8

# 5. Enforce retention (age + max count)
$metaItems = Get-ChildItem -Path $backupDir -Filter "*.metadata.json" | Sort-Object LastWriteTime -Descending
$cutoff = (Get-Date).AddDays(-$RetentionDays)
for ($i = 0; $i -lt $metaItems.Count; $i++) {
  $item = $metaItems[$i]
  if ($item.LastWriteTime -lt $cutoff -or $i -ge $MaxBackupsToRetain) {
    $parsed = Get-Content $item.FullName -Raw | ConvertFrom-Json
    if ($parsed.databaseBackupFile) { Remove-Item (Join-Path $backupDir $parsed.databaseBackupFile) -Force -ErrorAction SilentlyContinue }
    if ($parsed.attachmentsArchiveFile) { Remove-Item (Join-Path $backupDir $parsed.attachmentsArchiveFile) -Force -ErrorAction SilentlyContinue }
    Remove-Item $item.FullName -Force -ErrorAction SilentlyContinue
  }
}

Write-Host "Verified backup complete: $backupId ($bakFile)" -ForegroundColor Green
