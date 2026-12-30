# Phase 6 Initial Repository Audit

**Project:** General Physician Clinic Management System (`C:\AI Pro\clinic-online`)  
**Audit Date:** 2026-12-26  
**Baseline:** Phases 1–5 completed; `typecheck` (0 errors), `lint` (0 errors/0 warnings), `vitest run` (12 files / 71 tests passed).

## Gaps Identified for Phase 6 Closure

1. **Cloud Licensing Service Implementation:**
   - Local verifier (`src/modules/licensing/license-verifier.ts`) and HTTP boundary (`licensing-client.ts`) are complete and offline-tested.
   - **Gap:** Separate cloud licensing service domain engine (clinic registration, approval/rejection, license issuance, idempotent activation preserving `activatedAt`, renewal, suspension, revocation, device binding/replacement, credential hashing, Ed25519 signing, audit history) does not yet exist in the repository.
2. **Clinic Branding File Uploads (Logo & Doctor Signature):**
   - `src/app/(dashboard)/settings/prescription/page.tsx` and `PrescriptionSettingsClient` support text branding settings.
   - **Gap:** Dedicated API routes and UI uploader wired to `LocalFilesystemStorageProvider` for clinic logo and doctor signature (with magic-byte validation, size limit, UUID naming, clinic isolation, replacement, and authorized deletion) are missing.
3. **Offline Indic Font `@font-face` & Asset Structure:**
   - `src/app/globals.css` defines CSS custom properties (`--font-rx-latin`, `--font-rx-devanagari`, `--font-rx-kannada`) and A4 `@page` rules.
   - **Gap:** `public/fonts/` directory and explicit `@font-face` rules pointing to local SIL OFL Noto Sans / Noto Sans Devanagari / Noto Sans Kannada assets (with local system fallbacks) are not yet added.
4. **System Status Dashboard Enhancements:**
   - `/api/system/status` and `SystemStatusClient` display overall health, app version, expected schema version, and component health.
   - **Gap:** Add `backupSummary` (last successful backup ID/timestamp, verified backup count), `pendingMigrationsCount`, and `licensingSummary`.
5. **Release Candidate Documentation & Cross-Module Tests:**
   - Need comprehensive Phase 6 integration/authorization/licensing-service tests, database readiness audit of migrations `001`–`007`, printing acceptance checklist, release checklist, and production build verification (`npm.cmd run build`).

## Preservation Rules

- All Phase 1–5 modules, SQL migrations `001`–`007`, Windows deployment scripts, and legacy MongoDB/Mongoose files remain untouched unless minimally extended for integration.
- SQL Server Express installation and live database verification remain postponed (**PENDING**).
