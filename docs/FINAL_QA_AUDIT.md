# Final QA Initial Repository Audit (`E:\clinic`)

Date: 2026-12-30  
Stage: **Final QA — Phase A (Initial Audit before Fixes)**

## 1. Safety & Scope Checks
- Git status inspected: existing modified and untracked files across CLINIC-101 through CLINIC-105 preserved.
- No destructive SQL commands, table drops, resets, or unapproved migrations executed against `ClinicManagement`.
- `.env*` secrets are never printed or logged.

## 2. Initial Audit Findings

### A. Remaining Bare `requireUser()` API Routes (RBAC Hardening Opportunity)
Most routes already enforce `requirePermission(...)`, **except** these 15 endpoints which currently authenticate (`requireUser()`) without checking module permissions:
- `src/app/api/billing/invoices/[id]/route.ts` (`GET` → `billing.view`)
- `src/app/api/billing/receipts/[paymentId]/route.ts` (`GET` → `billing.view`)
- `src/app/api/dispensing/available-batches/route.ts` (`GET` → `dispensing.view`)
- `src/app/api/dispensing/history/route.ts` (`GET` → `dispensing.view`)
- `src/app/api/dispensing/records/[id]/route.ts` (`GET` → `dispensing.view`)
- `src/app/api/dispensing/records/[id]/receipt/route.ts` (`GET` → `dispensing.view`)
- `src/app/api/inventory/route.ts` (`GET` → `inventory.view`)
- `src/app/api/inventory/batches/route.ts` (`GET` → `inventory.view`)
- `src/app/api/inventory/movements/route.ts` (`GET` → `inventory.view`)
- `src/app/api/inventory/reports/[type]/route.ts` (`GET` → `inventory.view`)
- `src/app/api/inventory/suppliers/[id]/route.ts` (`PUT` → `inventory.manage`)
- `src/app/api/inventory/suppliers/[id]/status/route.ts` (`PATCH` → `inventory.manage`)
- `src/app/api/masters/counts/route.ts` (`GET` → `masters.view`)
- `src/app/api/masters/[category]/[id]/route.ts` (`GET` → `masters.view`, `PUT` → `masters.manage`)
- `src/app/api/masters/[category]/[id]/status/route.ts` (`PATCH` → `masters.manage`)

*(Intentional `requireUser()` endpoints: `GET /api/rbac/me` and `GET /api/settings`.)*

### B. Legacy Dependencies / Backup Files
- `package.json` still lists `mongoose: ^9.0.0` alongside `mssql` / `msnodesqlv8` (unused by active SQL Server clinic modules; do not remove without user approval).
- Backup files exist in working tree: `src/auth.ts.mongo-backup` and `src/lib/env.ts.mongo-backup`.

### C. Pending Migrations (Not Executed Automatically)
- `database/migrations/011_rbac_roles_and_permissions.sql` (CLINIC-102 RBAC tables & seed data)
- `database/migrations/012_clinic_settings_and_preferences.sql` (CLINIC-104 extended `dbo.ClinicSettings` columns & audit log)
