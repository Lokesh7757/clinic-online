# Backup & Recovery Runbook

> **Verification Status:** Logic, schemas, and unit tests are **offline-tested**. PowerShell scripts and SQL Server `.bak` execution are **PENDING** SQL Server Express installation.

## Backup Architecture

- Uses SQL Server native `BACKUP DATABASE ... WITH INIT, CHECKSUM` followed immediately by `RESTORE VERIFYONLY ... WITH CHECKSUM`.
- Never copies active `.mdf`/`.ldf` database files directly.
- Archives local `attachments\` alongside the `.bak` file.
- Writes a sanitized `.metadata.json` file (excludes database passwords, `AUTH_SECRET`, license keys, and patient records).
- **Encryption Note:** `encrypted` defaults to `false`. Do not claim backups are encrypted unless SQL Server TDE/backup encryption certificates or BitLocker volume encryption are configured and verified with documented key recovery.

## Daily Automated Backup (Windows Task Scheduler)

Schedule `deploy\windows\backup-daily.ps1` daily (recommended `21:30` local clinic time) with NTFS ACLs restricted to `SYSTEM`, `Administrators`, and the SQL Server service account:

```powershell
powershell.exe -ExecutionPolicy Bypass -File deploy\windows\backup-daily.ps1 `
  -ServerInstance "localhost\SQLEXPRESS" `
  -DatabaseName "ClinicProduction" `
  -DataRoot "C:\ProgramData\ClinicManagement" `
  -RetentionDays 30 `
  -MaxBackupsToRetain 30
```

## Administrator Restore Procedure

1. Stop the clinic application (`deploy\windows\stop-clinic.ps1`).
2. Take a fresh **pre-restore backup** of the current database.
3. Run `deploy\windows\restore-clinic.ps1` against an **isolated test database first** (e.g., `ClinicRestoreTest`) and type `CONFIRM RESTORE` when prompted.
4. Verify restored row counts (`Clinics`, `Users`, `Patients`, `Consultations`, `Prescriptions`, `IpdAdmissions`, `AuditLogs`) and confirm `dbo.SchemaMigrations` matches the expected version.
5. Verify attachment files referenced in `PatientAttachments` exist inside the restored `attachments\` directory.
6. Record the restore event in the clinic audit log.
