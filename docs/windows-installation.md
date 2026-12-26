# Windows 10/11 Installation Guide (64-bit)

> **Verification Status:** Scripts and Inno Setup blueprint are **implemented**. Live execution on a target Windows host with SQL Server Express is **PENDING**.

## Prerequisites

- Windows 10 or Windows 11 (64-bit)
- Node.js LTS `>=20.19.0` (64-bit)
- SQL Server Express (to be installed separately) + `sqlcmd` Command Line Utilities
- Administrator privileges for initial installation and NTFS permission setup

## Installer Strategy Evaluation

- **Selected:** PowerShell lifecycle scripts (`deploy/windows/*.ps1`) packaged with an **Inno Setup** blueprint (`deploy/windows/clinic-installer.iss`).
- **Rationale:** Lightweight, native Windows 64-bit installer support, clean separation of `{autopf}` binaries from `{commonappdata}` patient data, easy preservation of config/data across upgrades, and straightforward manual execution.

## Step-by-Step Setup

1. Install SQL Server Express (`localhost\SQLEXPRESS`) and create an isolated database (e.g., `ClinicProduction`).
2. Run as Administrator:
   ```powershell
   powershell.exe -ExecutionPolicy Bypass -File deploy\windows\install-clinic.ps1
   ```
3. Edit `C:\ProgramData\ClinicManagement\config\.env.production`:
   - Set a unique 32+ character `AUTH_SECRET`.
   - Confirm `SQLSERVER_DATABASE`, `SQLSERVER_INSTANCE`, and `UPLOAD_STORAGE_ROOT`.
4. Run SQL Server migrations `001`–`007` using `npm.cmd run db:migrate` (verify with `npm.cmd run db:status`).
5. Launch using the Desktop shortcut **Clinic Management** or:
   ```powershell
   powershell.exe -ExecutionPolicy Bypass -File deploy\windows\start-clinic.ps1
   ```
6. Verify local health at the `/api/health` endpoint on localhost port `3000`.
