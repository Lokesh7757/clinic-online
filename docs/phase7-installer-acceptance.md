# Phase 7 Windows Installer Acceptance

> **Overall Status:** **BLOCKED / PENDING** — Inno Setup (`ISCC.exe`) is NOT installed in this environment, so `deploy/windows/clinic-installer.iss` has NOT been compiled or executed on a clean Windows 10/11 64-bit VM.

## Implemented Assets Ready for Compilation

- `deploy/windows/clinic-installer.iss` (Inno Setup 64-bit blueprint; separates `{autopf}\ClinicManagement\app` from `{commonappdata}\ClinicManagement\`).
- `deploy/windows/install-clinic.ps1` (creates `data`, `attachments`, `backups`, `logs`, `config`, tightens NTFS ACLs, preserves existing `.env.production` and patient data).
- `deploy/windows/uninstall-clinic.ps1` (removes binaries & shortcut only; **preserves** `C:\ProgramData\ClinicManagement\`).
- `deploy/windows/start-clinic.ps1` / `stop-clinic.ps1` (localhost-only default `127.0.0.1:3000`, graceful shutdown).
- `deploy/windows/verify-deployment.ps1` (non-destructive readiness probe).

## Required Clean-Machine QA Steps

1. Install Inno Setup 6 and compile `deploy\windows\clinic-installer.iss`.
2. Run fresh install on a clean Windows 10/11 64-bit machine.
3. Confirm `C:\ProgramData\ClinicManagement\{data,attachments,backups,logs,config}` exist with restricted ACLs.
4. Confirm startup shortcut launches app bound only to `127.0.0.1:3000` (unless LAN mode explicitly enabled with HTTPS).
5. Upgrade over existing install and confirm patient data, attachments, backups, and config remain untouched.
6. Uninstall and confirm `C:\ProgramData\ClinicManagement\` is explicitly preserved.
