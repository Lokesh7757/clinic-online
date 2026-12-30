# Clinic Desk — SQL Server Migration Strategy & Compatibility Guide

Database: **`ClinicManagement`** (local Microsoft SQL Server Express, Windows Trusted Connection).

## Mandatory Pre-Migration Backup

Always take and verify a backup before applying any migration to an existing clinic database:

```powershell
sqlcmd -S "localhost\SQLEXPRESS" -d master -E -C -b -Q "BACKUP DATABASE [ClinicManagement] TO DISK = N'E:\clinic\backups\ClinicManagement_pre_migration.bak' WITH INIT, CHECKSUM, STATS = 10;"
sqlcmd -S "localhost\SQLEXPRESS" -d master -E -C -b -Q "RESTORE VERIFYONLY FROM DISK = N'E:\clinic\backups\ClinicManagement_pre_migration.bak' WITH CHECKSUM;"
```

## Duplicate `002_` Migration Findings

Two files in `database/migrations/` share version `'002'`:

1. **`002_complete_patient_schema.sql` (Canonical)**
   - Explicitly checks `IF DB_NAME() <> 'ClinicManagement' THROW ...`.
   - Requires `dbo.SchemaMigrations` with `Version = '001'` before running.
   - Adds `BloodGroup` (with `CK_Patients_BloodGroup` via `sp_executesql`), `EmergencyContact`, `dbo.PatientNumberSeq`, and `dbo.AuditLogs`.
2. **`002_patients_enhancements.sql` (Legacy — Do Not Delete or Rename)**
   - Creates `dbo.SchemaMigrations` if missing and inserts the same `Version = '002'`.
   - Kept in the repository only so older upgrade documentation and installed histories remain intact.
   - Because both guard with `IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')`, running one after the other is a safe no-op.

## Canonical Fresh-Install Sequence

Run these files in order on a clean `ClinicManagement` database (skip `002_patients_enhancements.sql`):

1. `database/migrations/001_core_clinic_opd.sql`
2. `database/migrations/002_complete_patient_schema.sql` *(canonical `002`)*
3. `database/migrations/003_patient_profile_and_concurrency.sql`
4. `database/migrations/004_clinical_inventory_billing.sql`
5. `database/migrations/005_consultation_lifecycle_and_vitals.sql`
6. `database/migrations/006_complete_clinic_masters.sql`
7. `database/migrations/007_prescription_management.sql`
8. `database/migrations/008_medicine_inventory_management.sql`
9. `database/migrations/009_medicine_dispensing_management.sql`
10. `database/migrations/010_advanced_billing_cash_closing.sql`

### Upgrade Strategy for Existing Databases

1. Check currently applied versions:
   ```sql
   SELECT Version, MigrationName, AppliedAt FROM dbo.SchemaMigrations ORDER BY Version;
   ```
2. Back up and verify `ClinicManagement`.
3. Run only the higher-numbered migrations not yet listed in `dbo.SchemaMigrations`.
4. Do **not** edit `dbo.SchemaMigrations` manually and do **not** rerun destructive scripts.

## Inventory Movement Table Compatibility Note

- Legacy migration `004_clinical_inventory_billing.sql` created `dbo.StockMovements`.
- Active Inventory (`008`) and Dispensing (`009`) modules use **`dbo.InventoryStockMovements`**.
- Do not drop `dbo.StockMovements` until existing clinic databases are confirmed empty or migrated; all new stock reporting queries should read from `dbo.InventoryStockMovements`.
