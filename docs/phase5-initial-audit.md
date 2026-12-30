# Phase 5 Initial Repository Audit

**Project:** General Physician Clinic Management System (`C:\AI Pro\clinic-online`)  
**Audit Date:** 2026-12-26  
**Scope:** Pre-implementation audit of Phases 1–4 before adding Phase 5 Windows deployment, lifecycle, backup, security, licensing, and diagnostics foundations.

## 1. Repository Structure & Runtime Stack

- **Framework:** Next.js `^16.0.0` (App Router), React `^19.2.0`, TypeScript `^5.9.2` (`strict: true`), Tailwind CSS `^4.1.13`.
- **Database Drivers:** `mssql` `^12.8.9` (primary local SQL Server Express architecture) and `mongoose` `^9.0.0` (legacy compatibility retained — must NOT be removed).
- **Auth & Validation:** `next-auth` `^5.0.0-beta.30` (Credentials + JWT session, 8-hour `maxAge`), `bcryptjs` `^3.0.2`, `zod` `^4.1.5`, `react-hook-form` `^7.62.0`.
- **Testing:** `vitest` `^5.1.2` (11 files / 58 tests passing as of Phase 4 completion), `@playwright/test` `^1.55.0`.
- **Node Engine:** `>=20.19.0`.

## 2. Environment Configuration (`src/lib/env.ts`)

- Validated with Zod (`envSchema`) and lazily cached via `getEnv()`.
- Already supports:
  - `AUTH_SECRET` (min 32 chars), `NEXT_PUBLIC_APP_URL`, `CLINIC_TIMEZONE` (IANA validated, default `Asia/Kolkata`), `LOG_LEVEL`.
  - `SQLSERVER_HOST`, `SQLSERVER_PORT`, `SQLSERVER_INSTANCE`, `SQLSERVER_DATABASE` (default `ClinicPhase1`), `SQLSERVER_USER`, `SQLSERVER_PASSWORD`, `SQLSERVER_ENCRYPT`, `SQLSERVER_TRUST_SERVER_CERT`.
  - `CLINIC_ADMIN_PATIENT_ACCESS` (`full | read_demographics | none`).
  - `UPLOAD_STORAGE_ROOT` (default `./storage/patient-attachments`), `UPLOAD_MAX_BYTES` (default 5 MB, max 25 MB), `UPLOAD_ALLOW_PDF` (default `false`).
  - `LICENSE_SERVICE_URL`, `LICENSE_PUBLIC_KEY_PEM`, `LICENSE_OFFLINE_GRACE_DAYS` (default `7`), `LICENSE_EXPIRY_MODE` (`read_only | grace_full | locked`).
- **Gap Identified:** Needs optional production ops env vars for `PROGRAM_DATA_ROOT`, `BACKUP_DIR`, `LOG_DIR`, `BACKUP_RETENTION_DAYS`, `BACKUP_MAX_COUNT`, `BACKUP_DAILY_TIME`, `APP_VERSION`, and `LAN_MODE_ENABLED` (default `false`).

## 3. SQL Server Connection & Migrations

- **Connection:** `src/lib/db/sqlserver.ts` provides a cached `sql.ConnectionPool` (`max: 10`, `min: 0`, `idleTimeoutMillis: 30_000`, `useUTC: true`, `enableArithAbort: true`) and `withSqlTransaction`.
- **Existing SQL Migrations (`database/sqlserver/`):**
  1. `001_phase1_schema.sql`
  2. `002_indexes.sql`
  3. `003_seed_roles.sql`
  4. `004_phase2_schema.sql`
  5. `005_phase2_indexes.sql`
  6. `006_phase3_localization.sql`
  7. `007_phase4_ipd.sql`
- **Gap Identified:** No automated migration runner (`npm run db:migrate`), no migration status inspector (`npm run db:status`), no `SchemaMigrations` history/checksum tracking, and no pre-upgrade backup requirement check.
- **Note:** SQL Server Express is NOT installed on this development machine. All live SQL migration executions remain **PENDING**.

## 4. Local Filesystem Storage (`src/lib/storage/file-storage.ts`)

- Implements `LocalFilesystemStorageProvider` with:
  - Magic-byte file signature validation (JPEG, PNG, optional PDF).
  - Size limits and MIME matching.
  - Display filename sanitization (`sanitizeDisplayFilename`).
  - Path traversal prevention (`resolveSafePath` checking `root + path.sep`).
  - UUID filenames and SHA-256 `fileHash`, written exclusively with `{ flag: "wx" }`.
- **Gap Identified:** Default storage path `./storage/patient-attachments` is relative to the app directory; Windows production deployments must store attachments under `C:\ProgramData\ClinicManagement\attachments` (separate from application binaries).

## 5. Authentication & Security

- **Auth (`src/auth.ts`):** Uses `next-auth` v5 Credentials provider with Zod validation, `loginRateLimiter` (5 attempts / 15 min), per-user account lockout (`failedAttempts`, `lockedUntil`), `ACTIVE` status check, audit logging on login success/failure/blocked, `httpOnly`, `sameSite: "lax"`, `secure: NODE_ENV === "production"`, and 8-hour JWT expiry.
- **Crypto (`src/lib/security/crypto.ts`):** `sha256Hex`, `generateOpaqueToken`, `safeEqualHex` (`timingSafeEqual`), and `verifyEd25519Signature` (public key only).
- **Security Headers (`next.config.ts`):** Sets `poweredByHeader: false` and `serverActions.bodySizeLimit: "1mb"`, but lacks `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, and `Cache-Control` rules for sensitive routes.

## 6. Licensing Module (`src/modules/licensing/`)

- `license-verifier.ts`: Already implements strict Ed25519 signature verification over canonical JSON, clinic/device binding, clock rollback detection (`5 min` tolerance), status handling (`PENDING`, `ACTIVE`, `EXPIRED`, `SUSPENDED`, `REVOKED`), offline grace period (`LICENSE_OFFLINE_GRACE_DAYS`), and expiry mode (`read_only`, `grace_full`, `locked`).
- `licensing-client.ts`: Implements `HttpCloudLicensingClient` (enforcing HTTPS outside localhost) and `UnconfiguredCloudLicensingClient` (failing explicitly with `503 LICENSING_SERVICE_NOT_CONFIGURED`).
- **Gap Identified:** Needs an admin-facing licensing status/diagnostics API and richer `/license` UI showing current policy, device identifier hash, expiry mode, offline grace, and cloud service configuration state without sending any patient data.

## 7. Existing Health, Ops, Backup & Windows Deployment

- **Health Endpoints:** None exist yet (`/api/health`, `/api/health/database`, `/api/health/storage`, `/api/health/licensing` must be created).
- **Logging & Diagnostics:** No structured rotating logger or sanitized admin diagnostic report generator exists yet.
- **Backup & Restore:** Only documentation exists (`docs/backup-and-restore.md`); no executable PowerShell scripts, metadata validation, retention logic, admin API routes, or admin UI exist yet.
- **Windows Installer & Lifecycle:** No `deploy/windows/` installer/uninstaller/startup/shutdown scripts exist yet.
- **Admin UI:** `src/app/(dashboard)/settings/page.tsx` and `src/app/(dashboard)/license/page.tsx` are currently static informational pages.

## 8. Preservation Commitments

- Keep all Phase 1–4 modules, SQL migrations `001`–`007`, and legacy MongoDB/Mongoose files intact.
- Do not install SQL Server Express or claim live SQL Server / Windows installer / cloud licensing execution until actually run.
