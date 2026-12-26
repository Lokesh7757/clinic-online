# Phase 6 Database Readiness Audit (SQL Server Express)

> **Status:** Static audit complete. Live execution against SQL Server Express is **PENDING**.

## Migration Sequence Review (`database/sqlserver/`)

1. `001_phase1_schema.sql` — Core tables (Clinics, Users, Patients, Notes, Attachments, Licensing, AuditLogs).
2. `002_indexes.sql` — Phase 1 indexes.
3. `003_seed_roles.sql` — Role seed rows.
4. `004_phase2_schema.sql` — OPD, consultations, prescriptions, masters, inventory, dispensing, billing.
5. `005_phase2_indexes.sql` — Phase 2 indexes.
6. `006_phase3_localization.sql` — Multilingual labels, translations, templates, print branding.
7. `007_phase4_ipd.sql` — IPD wards, beds, admissions, observations, notes, orders, MAR, transfers, discharge, charges.

## Key Consistency Checks

- Ordering validated programmatically by `validateMigrationSequence()` (`src/lib/ops/migrations.ts`).
- `dbo.SchemaMigrations` tracking with SHA-256 checksum drift detection in `scripts/db-migrate.ts`.
- Pre-upgrade backup gate (`PRE_UPGRADE_BACKUP_CONFIRMED=true`) required on existing databases.
- UTC timestamps (`DATETIME2`, `SYSUTCDATETIME()`), integer-paise / exact decimal billing precision, filtered unique indexes preventing duplicate active beds/patients/MAR doses/daily charges.

## Later Live Execution Commands

```powershell
# Isolated test database only
npm.cmd run db:status
npm.cmd run db:migrate
```
