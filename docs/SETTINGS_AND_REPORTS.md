# Settings & Reports Architecture (CLINIC-104)

Centralized clinic settings and live SQL Server reporting for **Clinic Desk** (`E:\clinic`, `ClinicManagement`).

## 1. Settings Architecture

### Database Schema (Migration `012`)
File: `database/migrations/012_clinic_settings_and_preferences.sql` (forward-only, idempotent, **not executed automatically**).

Extends existing `dbo.ClinicSettings` (`ClinicKey = 'primary'`) with:
- Clinic Profile: `DoctorQualifications`, `LogoUrl`, `OpeningHours`, `WorkingDays`, `DateFormat`, `TimeFormat`, `DefaultLanguage`, `PrescriptionFooter`
- OPD & Tokens: `TokenPrefix`, `DailyTokenResetEnabled`, `AllowWalkIns`, `DefaultConsultationFeePaise`, `FollowUpFeePaise`, `FollowUpValidityDays`
- Inventory: `DefaultLowStockThreshold`, `ExpiryAlertDays`, `DefaultMedicineUnit`
- Billing & Receipts: `ReceiptFooter`, `DiscountEnabled`, `MaxDiscountPercent`, `TaxEnabled`, `DefaultTaxPercent`
- Audit: `UpdatedByUserId` + immutable `dbo.ClinicSettingsAuditLogs`

**Rollback (only after backup):**
```sql
DROP TABLE IF EXISTS dbo.ClinicSettingsAuditLogs;
DELETE FROM dbo.SchemaMigrations WHERE Version = '012';
```

### API Endpoints
- `GET /api/settings` — returns settings (gracefully falls back to Migration `001` core columns + defaults if Migration `012` is not yet applied).
- `PUT /api/settings` — updates a single section (`clinic`, `opd`, `inventory`, `billing`) inside a `SERIALIZABLE` SQL transaction (`settings.manage`), logging changes to `dbo.ClinicSettingsAuditLogs`.
- `GET /api/settings/users` — lists clinic users with CLINIC-102 roles (`users.manage`).
- `PATCH /api/settings/users/[userId]/status` — activates/deactivates a user (`users.manage`, prevents self-deactivation).

## 2. Reports Module

All reports query actual SQL Server data with parameterized inputs. **Financial revenue strictly counts completed `dbo.InvoicePayments` on non-voided invoices**—never unpaid invoices.

### Report Types & Permissions (`GET /api/reports/[type]`)
| Type | Permission | Highlights |
| --- | --- | --- |
| `dashboard` | `reports.view` | Total/new patients, visits, completed/pending consultations, received revenue, outstanding balance |
| `patients` | `patients.view` | Registered, new, returning patients, daily registration trends |
| `opd` | `opd.view` | Daily total, waiting, in-consultation, completed, cancelled counts |
| `consultations` | `consultations.view` | Finalized vs draft counts, top diagnoses |
| `inventory` | `inventory.view` | Current stock, low-stock count, expired & near-expiry batches |
| `financial` | `billing.view` | Daily collections, payment method breakdown, outstanding balance, voided invoice count |

### Date Range Filtering
Handled by `src/modules/reports/date-range.ts` (`Asia/Kolkata` timezone):
- Presets: `today`, `yesterday`, `last_7_days`, `last_30_days`, `this_month`, `previous_month`, `this_year`, `custom` (`from` & `to` validated as `YYYY-MM-DD`, `from <= to`).

### CSV Export
Append `&format=csv` to any `/api/reports/[type]` URL. Uses `csvCell()` from `src/lib/format.ts` (RFC-4180 escaping + spreadsheet formula-injection neutralization) and enforces the exact same server-side RBAC permission.

## 3. Running Focused Tests

```powershell
cd E:\clinic
npx vitest run src/lib/settings-reports.test.ts src/lib/integration.test.ts src/lib/rbac.test.ts
```
