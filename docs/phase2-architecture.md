# Phase 2 Architecture & Migration Summary

## Scope Implemented
Phase 2 extends the Phase 1 SQL Server architecture without modifying Phase 1 migrations or removing legacy MongoDB/Mongoose files:
- **Migrations:** `database/sqlserver/004_phase2_schema.sql` and `005_phase2_indexes.sql`
- **Masters:** `Companies`, `Medicines`, `Diseases`, `Symptoms` (soft deactivation, clinic-scoped unique constraints)
- **OPD & Tokens:** `Visits`, `TokenCounters` (`MERGE ... WITH (HOLDLOCK)` atomic token per `ClinicId`, `DoctorId`, `BusinessDate` in `CLINIC_TIMEZONE`, default `Asia/Kolkata`)
- **Consultations & Vitals:** `Consultations`, `ConsultationRevisions` (mandatory reason & JSON snapshot when amending completed consultations), `ConsultationVitals`, `ConsultationSymptoms`, `ConsultationDiagnoses`
- **Prescriptions:** `Prescriptions`, `PrescriptionItems` (immutable medicine name/strength/dosage-form snapshots; English-first printable layout extensible for `hi`, `mr`, `kn` in Phase 3)
- **Inventory & Dispensing:** `StockBatches`, `StockMovements`, `Dispensings`, `DispensingItems` (`CHECK (AvailableQuantity >= 0)`, expiry check before dispensing, atomic rollback on failure, external fulfillment skips stock deduction)
- **Billing & Payments:** `InvoiceNumberCounters`, `Invoices`, `InvoiceLines`, `Payments`, `PaymentAdjustments` (`DECIMAL(18, 2)` persistence, exact integer-paise server calculations, no GST applied by default, immutable payments, overpayment rejection)
- **Dashboard:** Live SQL aggregation endpoint `/api/dashboard/summary` scoped by clinic and doctor ownership

## Verification Status
- SQL Server Express is **not installed** on the current development machine, so DDL execution (`004`–`005`), transactional locking under concurrent load, live API queries, Playwright E2E workflows, and backup/restore tests against the new tables remain **unverified** until SQL Server Express is provisioned.
- Unit tests, TypeScript strict checking, and ESLint run locally without requiring a live SQL Server instance.

## Phase 3 Readiness
- `Prescriptions.LanguageCode` supports `'en'`, `'hi'`, `'mr'`, `'kn'`.
- `PrescriptionPrintView` isolates labels in a dictionary object so multilingual templates can plug in cleanly during Phase 3.
