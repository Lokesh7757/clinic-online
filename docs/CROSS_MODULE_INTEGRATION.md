# Cross-Module Integration Architecture (CLINIC-103)

End-to-end OPD integration guide for **Clinic Desk** (`E:\clinic`, Next.js + SQL Server Express `ClinicManagement`).

## 1. Module Relationship Diagram

```mermaid
flowchart LR
    P["Patients (dbo.Patients)"] --> V["OPD Visits & Tokens (dbo.Visits / dbo.TokenCounters)"]
    V --> C["Consultations & Vitals (dbo.Consultations / dbo.Vitals)"]
    M["Masters (Medicines / Diseases / Symptoms)"] --> C
    M --> RX["Prescriptions (dbo.Prescriptions / Items)"]
    C --> RX
    RX --> D["Dispensing (dbo.MedicineDispensings / Items)"]
    INV["Inventory Batches (dbo.MedicineBatches / dbo.InventoryStockMovements)"] --> D
    V --> B["Invoices (dbo.Invoices / dbo.InvoiceItems)"]
    D --> B
    B --> PAY["Payments & Receipts (dbo.InvoicePayments / dbo.PaymentReceiptNumberSeq)"]
    B --> AUD["Audit & Cash Closing (dbo.InvoiceAuditLogs / dbo.DailyCashClosings)"]
```

## 2. End-to-End OPD Workflows

### Workflow A: New Patient
1. Register patient (`POST /api/patients`, `patients.create`) with unique `PatientNumber` and duplicate detection (`POST /api/patients/duplicates`).
2. Create walk-in OPD visit (`POST /api/opd/visits`, `opd.manage`). Atomically allocates daily sequential token in `dbo.TokenCounters` (`Asia/Kolkata`) inside a `SERIALIZABLE` transaction and rejects duplicate active tokens (`WAITING`/`IN_CONSULTATION`) for the same patient on the same day (`409 DUPLICATE_ACTIVE_VISIT`).
3. Start/save consultation (`PUT /api/consultations/[visitId]`, `consultations.manage`). Atomically transitions `dbo.Visits.Status` from `WAITING` → `IN_CONSULTATION`.
4. Record vitals (auto-computes BMI), symptoms, and diagnosis.
5. Create & finalize prescription (`POST /api/prescriptions`, `POST /api/prescriptions/[id]/finalize`, `prescriptions.manage`). Does **not** deduct inventory stock.
6. Finalize consultation (`POST /api/consultations/[visitId]/finalize`, `consultations.manage`). Atomically locks consultation as `FINALIZED` and transitions `dbo.Visits.Status` → `COMPLETED`.
7. Generate invoice (`POST /api/billing/invoices`, `billing.create`) and record payment (`POST /api/billing/invoices/[id]/payments`, `billing.payment`).

### Workflow B: Existing Patient
1. Search patient by registration number, name, or phone (`GET /api/patients?search=...`, `patients.view`).
2. Open profile (`GET /api/patients/[id]`) to view complete visit history.
3. Issue a new daily OPD token (`POST /api/opd/visits`) linked to the existing `PatientId` (no duplicate patient registration).
4. Continue consultation → prescription → dispensing → billing → payment as in Workflow A.

### Workflow C: Medicine Dispensing
1. Open finalized prescription queue (`GET /api/dispensing`, `dispensing.view`) and detail (`GET /api/dispensing/[prescriptionId]`).
2. Confirm dispensing (`POST /api/dispensing/confirm`, `dispensing.create`):
   - Validates available batch stock inside a SQL transaction.
   - Prevents over-dispensing and duplicate deductions.
   - Records `DISPENSED` rows in `dbo.InventoryStockMovements`.
   - Creates a supplementary invoice linked via `DispensingItemId` for actual dispensed quantities only (never modifying paid consultation invoices or charging for undispensed medicines).

### Workflow D: Payment & Audit
1. View billable visits (`GET /api/billing/visits`, `billing.view`) and invoices (`GET /api/billing/invoices`).
2. Record full or partial payment (`POST /api/billing/invoices/[id]/payments`, `billing.payment`) with `idempotencyKey` and unique receipt number (`RCPT-YYYY-00001`).
3. Refunds (`billing.refund`), voids with mandatory reason (`billing.void`), and daily cash closing (`billing.cash_close`) are logged in `dbo.InvoiceAuditLogs`.

## 3. SQL Transaction & Concurrency Strategy

- **Daily token generation:** `SERIALIZABLE` + `UPDLOCK, HOLDLOCK` on `dbo.TokenCounters` and `dbo.Visits` duplicate active-token check.
- **Consultation ↔ Visit sync:** `upsertConsultationCore()` updates `dbo.Visits.Status` in the same `SERIALIZABLE` transaction as `dbo.Consultations` and `dbo.Vitals`. Cancelled visits are never overwritten.
- **Dispensing ↔ Inventory ↔ Billing:** `confirmDispensing()` atomically deducts batch stock, writes `dbo.InventoryStockMovements`, inserts `dbo.MedicineDispensings`, and creates the supplementary `dbo.Invoices` row using `DispensingItemId` uniqueness.
- **Payments & Voids:** `SERIALIZABLE` + `UPDLOCK, HOLDLOCK`, unique receipt sequence (`dbo.PaymentReceiptNumberSeq`), idempotency keys, and mandatory audit log entries.

## 4. Database Changes

No new SQL schema migration was required for CLINIC-103. All integrations reuse existing tables from Migrations `001`–`011` (`docs/DATABASE_MIGRATIONS.md`).

## 5. Server-Side RBAC Integration (CLINIC-102)

All integrated API routes now enforce live server-side permissions via `requirePermission()`:
- **Patients:** `patients.view`, `patients.create`, `patients.update`, `patients.archive`
- **OPD & Dashboard:** `opd.view`, `opd.manage`, `dashboard.view`
- **Consultations:** `consultations.view`, `consultations.manage`
- **Prescriptions:** `prescriptions.view`, `prescriptions.manage`
- **Masters:** `masters.view`, `masters.manage`
- **Inventory:** `inventory.view`, `inventory.manage`, `inventory.adjust`
- **Dispensing:** `dispensing.view`, `dispensing.create`, `dispensing.return`, `dispensing.return_approve`
- **Billing:** `billing.view`, `billing.create`, `billing.payment`, `billing.refund`, `billing.void`, `billing.cash_close`

## 6. Running Focused Integration Tests

```powershell
cd E:\clinic
npx vitest run src/lib/integration.test.ts src/lib/rbac.test.ts
```

Note: Do not run destructive tests against the live `ClinicManagement` database.
