# Windows Upgrade, Rollback & Uninstall Guide

> **Verification Status:** Implemented and documented. Live Windows installer upgrade/uninstall testing is **PENDING**.

## Pre-Upgrade Checklist (Mandatory)

1. Run a verified SQL Server + attachments backup via `deploy\windows\backup-daily.ps1`.
2. Confirm `verifiedWithRestoreVerifyOnly: true` in the generated `.metadata.json`.
3. Stop the running app via `deploy\windows\stop-clinic.ps1`.

## Upgrade Procedure

1. Verify the release package checksum/signature manually (automatic background updates are disabled until code signing is configured).
2. Replace application binaries in `C:\Program Files\ClinicManagement\app\` (or run the compiled Inno Setup installer).
3. Run `deploy\windows\install-clinic.ps1` — existing `C:\ProgramData\ClinicManagement\config\.env.production`, patient records, attachments, and backups are **preserved**.
4. Review pending migrations with `npm.cmd run db:status`.
5. Run `npm.cmd run db:migrate` with `PRE_UPGRADE_BACKUP_CONFIRMED=true` after verifying the pre-upgrade backup.
6. Restart using `deploy\windows\start-clinic.ps1` and check `/api/health`.

## Rollback Procedure

1. Stop the application via `deploy\windows\stop-clinic.ps1`.
2. Restore the previous application binaries.
3. If a migration ran and must be reverted, restore the pre-upgrade SQL Server `.bak` and attachments archive using `deploy\windows\restore-clinic.ps1` into an isolated verification database first.

## Uninstall Procedure

Run `deploy\windows\uninstall-clinic.ps1`. It removes only:
- Running process (stopped gracefully).
- Desktop shortcut (`Clinic Management.lnk`).
- Application binaries in `C:\Program Files\ClinicManagement\app\`.

It **explicitly preserves** `C:\ProgramData\ClinicManagement\` (patient data, attachments, backups, logs, and config).
