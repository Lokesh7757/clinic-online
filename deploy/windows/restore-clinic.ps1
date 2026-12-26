<#
.SYNOPSIS
  Administrator-controlled SQL Server restore script.
  Validates metadata & RESTORE VERIFYONLY, requires explicit confirmation,
  and protects against accidental overwrite of the active database.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$MetadataFile,
  [Parameter(Mandatory = $true)][string]$TargetDatabaseName,
  [string]$ServerInstance = "localhost\SQLEXPRESS",
  [string]$DataRoot       = "C:\ProgramData\ClinicManagement",
  [switch]$AllowActiveOverwrite
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $MetadataFile)) { throw "Backup metadata file not found: $MetadataFile" }
$meta = Get-Content $MetadataFile -Raw | ConvertFrom-Json
if (-not $meta.verifiedWithRestoreVerifyOnly) {
  throw "Refusing restore: backup metadata does not confirm RESTORE VERIFYONLY."
}

$backupDir = Split-Path $MetadataFile -Parent
$bakFile = Join-Path $backupDir $meta.databaseBackupFile
if (-not (Test-Path $bakFile)) { throw "Backup .bak file missing: $bakFile" }

# Re-verify SHA-256 checksum
$actualHash = (Get-FileHash -Path $bakFile -Algorithm SHA256).Hash.ToLowerInvariant()
if ($meta.databaseChecksumSha256 -and $actualHash -ne $meta.databaseChecksumSha256.ToLowerInvariant()) {
  throw "Checksum mismatch! Expected $($meta.databaseChecksumSha256), got $actualHash."
}

if ($TargetDatabaseName -ieq $meta.databaseName -and -not $AllowActiveOverwrite) {
  throw "Refusing to overwrite active database '$TargetDatabaseName' without -AllowActiveOverwrite."
}

$confirm = Read-Host "Type 'CONFIRM RESTORE' to restore $($meta.backupId) into [$TargetDatabaseName]"
if ($confirm -ne "CONFIRM RESTORE") {
  throw "Restore cancelled by operator."
}

& sqlcmd -S $ServerInstance -E -b -Q "RESTORE VERIFYONLY FROM DISK = N'$bakFile' WITH CHECKSUM;"
if ($LASTEXITCODE -ne 0) { throw "RESTORE VERIFYONLY failed with exit code $LASTEXITCODE" }

Write-Host "Backup verified. Execute RESTORE DATABASE [$TargetDatabaseName] with MOVE paths verified via RESTORE FILELISTONLY." -ForegroundColor Yellow
& sqlcmd -S $ServerInstance -E -b -Q "RESTORE FILELISTONLY FROM DISK = N'$bakFile';"
