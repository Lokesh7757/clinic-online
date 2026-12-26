# Phase 5 Production Readiness Acceptance Report

## Feature Status Matrix

| Area | Status | Notes |
| --- | --- | --- |
| Initial Repository Audit | Completed | `docs/phase5-initial-audit.md` |
| Windows Deployment & Installer Scripts | Implemented | `deploy/windows/*.ps1` + Inno Setup blueprint `clinic-installer.iss` (build/test on target Windows host **PENDING**) |
| Health Endpoints (`/api/health*`) | Implemented & Offline-Tested | Sanitized responses; live SQL probe **PENDING** |
| Migration Runner (`db:migrate`, `db:status`) | Implemented & Offline-Tested | `SchemaMigrations` history + checksum drift + pre-upgrade backup gate; live SQL execution **PENDING** |
| Backup & Restore Subsystem | Implemented & Offline-Tested | Schemas, retention, restore safety checks, PowerShell scripts; live `.bak`/`RESTORE VERIFYONLY` **PENDING** |
| Security Hardening | Implemented | Security headers, cache control, server-side RBAC, sanitized logs/diagnostics |
| Cloud Licensing Boundary | Implemented & Offline-Tested | Existing Ed25519 verifier preserved; external service deployment **PENDING** |
| Admin UI Pages | Implemented | `/settings/system`, `/settings/backups`, `/settings/diagnostics`, `/settings/updates`, upgraded `/settings` & `/license` |
| LAN Readiness & Update Policy | Documented | Localhost-only default; manual verified installer policy |

## Pending Production Acceptance Tasks

1. Install SQL Server Express and `sqlcmd` on the target Windows clinic host.
2. Execute migrations `001`–`007` using `npm.cmd run db:migrate` and verify with `npm.cmd run db:status`.
3. Execute `deploy/windows/backup-daily.ps1` and test a full restore using `deploy/windows/restore-clinic.ps1` on an isolated database.
4. Compile and test `deploy/windows/clinic-installer.iss` on a clean Windows 10/11 64-bit machine (install, upgrade, and uninstall preserving `C:\ProgramData\ClinicManagement\`).
5. Deploy the separate Cloud Licensing Service with its private Ed25519 key and configure `LICENSE_SERVICE_URL` and `LICENSE_PUBLIC_KEY_PEM`.
6. Run live Playwright E2E suites with `RUN_LIVE_E2E=1`.
