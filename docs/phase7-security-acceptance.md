# Phase 7 Security & Privacy Acceptance

## Verified Offline Controls

- **Authentication & Session:** `next-auth` v5 Credentials + `bcryptjs` + Zod validation + `loginRateLimiter` (5 attempts / 15 min) + DB account lockout + `httpOnly`, `sameSite: "lax"`, `secure` in production, 8-hour JWT expiry.
- **Server-Side Authorization:** `requireUser()` enforced at API boundaries; `assertCanAccessPatient` enforces clinic isolation and doctor-wise ownership across OPD, attachments, prescriptions, and IPD; `CLINIC_ADMIN` enforced on `/api/system/*`, clinic logo uploads, and ward/bed mutations.
- **Upload & Path Protection:** Magic-byte validation (JPEG/PNG/optional PDF), size limits (2 MB branding, configurable `UPLOAD_MAX_BYTES` attachments), UUID filenames, SHA-256 hashing, path-traversal prevention (`resolveSafePath`).
- **Headers & Privacy:** `poweredByHeader: false`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, compatible `Content-Security-Policy`, `Cache-Control: no-store` on `/api/*` and patient/clinical/IPD/billing routes.
- **Secret Redaction & Zero Patient Data Leakage:** Structured logger redacts passwords, bearer tokens, private keys, phone numbers, and clinical keys; Cloud Licensing Service uses `.strict()` Zod schemas rejecting any patient data fields.
- **Build Hygiene:** No secrets exist in source code, docs, or installer scripts.

## Pending Live Security Checks

- Verify NTFS ACLs on `C:\ProgramData\ClinicManagement\` after running `install-clinic.ps1` on target Windows host.
- Provision least-privilege SQL Server Express login for runtime queries.
- Execute authenticated cross-doctor and cross-role Playwright matrix tests against live SQL Server Express (`RUN_LIVE_E2E=1`).
- Verify HTTPS certificate setup before any optional LAN mode deployment.
