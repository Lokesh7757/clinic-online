# Phase 7 Backup & Restore Drill Report

> **Overall Status:** **PENDING LIVE VERIFICATION** — Offline unit tests for scheduling, metadata schema, retention pruning, and restore safety rules pass. Live SQL Server `.bak` creation, `RESTORE VERIFYONLY`, attachment archive recovery, and restore onto an isolated database have NOT been executed because SQL Server Express is not installed.

## Scripts Ready for Live Drill

- `deploy/windows/backup-daily.ps1` (`BACKUP DATABASE ... WITH INIT, CHECKSUM`, `RESTORE VERIFYONLY ... WITH CHECKSUM`, attachment zip archive, sanitized `.metadata.json`, age & count retention pruning).
- `deploy/windows/restore-clinic.ps1` (metadata verification, SHA-256 checksum check, active-overwrite guard, explicit `CONFIRM RESTORE` prompt, `RESTORE FILELISTONLY`).

## Recovery Limitations Documented

- Backups default to `encrypted: false` until SQL Server certificate/TDE or BitLocker volume encryption and key recovery are configured and verified.
- Attachment archives and `.bak` files must be backed up together to maintain metadata-to-file consistency.
- At least one off-machine copy (encrypted external USB drive or local NAS) is required for hardware-failure recovery.
