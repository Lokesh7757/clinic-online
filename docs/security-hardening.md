# Security Hardening Review (Phase 5)

## Implemented Controls

- **Authentication (`src/auth.ts`):**
  - `next-auth` Credentials provider with `bcryptjs` password hashing and Zod validation.
  - Sliding-window rate limiter (`loginRateLimiter`: 5 attempts / 15 min) plus database lockout (`failedAttempts`, `lockedUntil`).
  - `httpOnly`, `sameSite: "lax"`, `secure` in production, 8-hour JWT session expiry.
  - Audit logging for `LOGIN`, `LOGIN_FAILED`, and `LOGIN_BLOCKED`.
- **Authorization (Server-Side):**
  - Every API route validates session via `requireUser()`.
  - Doctor-wise patient ownership enforced via `assertCanAccessPatient` across OPD, prescriptions, attachments, and IPD.
  - Administrative routes (`/api/system/*`, wards/beds mutations, backups, restore, diagnostics) strictly enforce `actor.role === "CLINIC_ADMIN"`.
- **Input & File Security:**
  - Zod schema validation and parameterized SQL Server queries (`mssql` `.input(...)`).
  - Magic-byte signature checking (JPEG, PNG, optional PDF), MIME verification, size limit (`UPLOAD_MAX_BYTES`), UUID filenames, path-traversal prevention (`resolveSafePath`), SHA-256 hashing.
- **Security Headers (`next.config.ts`):**
  - `poweredByHeader: false`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - Compatible `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`).
  - `Cache-Control: no-store, max-age=0` on `/api/*` and `private, no-store` on patient/prescription/consultation/IPD/billing routes.
- **Sanitized Logging & Diagnostics (`src/lib/ops/logger.ts`, `diagnostics.ts`):**
  - Automatic redaction of passwords, bearer tokens, private keys, Indian mobile numbers, and clinical/sensitive object keys.
  - Public `/api/health*` endpoints never expose credentials, connection strings, or raw filesystem paths.

## Pending Operational Hardening

- HTTPS certificate provisioning if optional LAN mode is ever enabled (`secure: true` cookie requires HTTPS or localhost).
- Full SQL Server least-privilege database user provisioning during live deployment.
- Live penetration testing and Playwright authenticated role-matrix tests against SQL Server Express.
