# SQL Server Backup & Restore Guide (Local Clinic Deployment)

> **Verification Status:** These SQL scripts and procedures have **not** yet been executed against a live SQL Server Express instance because SQL Server Express is not installed on the development machine. Test the full backup and restore cycle on the target clinic host before going live.

## 1. Recommended Schedule & Storage

- **Frequency:** Daily automated FULL backup at end of clinic hours (e.g., 21:30 IST), plus a secondary copy to an encrypted external USB drive or local NAS.
- **Directory:** Configure a dedicated backup folder outside the web root (for example `D:\ClinicBackups\SQL\`) with restricted NTFS permissions (SYSTEM + SQL Server service account + Clinic IT Admin only).
- **Retention:** Retain 30 daily backups and 12 monthly backups.
- **Attachments Backup:** Back up `UPLOAD_STORAGE_ROOT` alongside the SQL Server `.bak` file so database metadata (`PatientAttachments`) and files remain in sync.

## 2. Sample Daily Backup Script (PowerShell — Run via Windows Task Scheduler)

```powershell
param(
  [string]$ServerInstance = "localhost\SQLEXPRESS",
  [string]$DatabaseName   = "ClinicPhase1",
  [string]$BackupDir      = "D:\ClinicBackups\SQL",
  [int]$RetentionDays     = 30
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmssZ")
$backupFile = Join-Path $BackupDir "${DatabaseName}_${timestamp}.bak"
$logFile = Join-Path $BackupDir "backup_history.log"

try {
  $sql = "BACKUP DATABASE [$DatabaseName] TO DISK = N'$backupFile' WITH INIT, CHECKSUM, STATS = 10;"
  sqlcmd -S $ServerInstance -E -b -Q $sql
  if ($LASTEXITCODE -ne 0) { throw "sqlcmd backup failed with exit code $LASTEXITCODE" }

  # Verify backup integrity immediately
  $verifySql = "RESTORE VERIFYONLY FROM DISK = N'$backupFile' WITH CHECKSUM;"
  sqlcmd -S $ServerInstance -E -b -Q $verifySql
  if ($LASTEXITCODE -ne 0) { throw "RESTORE VERIFYONLY failed with exit code $LASTEXITCODE" }

  # Enforce retention
  Get-ChildItem -Path $BackupDir -Filter "${DatabaseName}_*.bak" |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } |
    Remove-Item -Force

  Add-Content -Path $logFile -Value "$timestamp SUCCESS $backupFile"
} catch {
  Add-Content -Path $logFile -Value "$timestamp FAILURE $($_.Exception.Message)"
  throw
}
```

## 3. Restore Instructions (Test Quarterly on an Isolated Database)

1. Stop the clinic Next.js service before restoring production data.
2. Restore to a test database first to verify contents:
   ```sql
   RESTORE FILELISTONLY FROM DISK = N'D:\ClinicBackups\SQL\ClinicPhase1_YYYYMMDD_HHMMSSZ.bak';
   RESTORE DATABASE [ClinicPhase1_RestoreTest]
   FROM DISK = N'D:\ClinicBackups\SQL\ClinicPhase1_YYYYMMDD_HHMMSSZ.bak'
   WITH MOVE N'ClinicPhase1' TO N'D:\SQLData\ClinicPhase1_RestoreTest.mdf',
        MOVE N'ClinicPhase1_log' TO N'D:\SQLData\ClinicPhase1_RestoreTest_log.ldf',
        RECOVERY, CHECKSUM;
   ```
3. Run row-count checks on `Clinics`, `Users`, `Patients`, `PatientNotes`, `PatientAttachments`, and `AuditLogs`.
4. Confirm attachment files referenced by `PatientAttachments.StoragePath` exist in the backed-up `UPLOAD_STORAGE_ROOT`.
5. Drop `[ClinicPhase1_RestoreTest]` after verification.
