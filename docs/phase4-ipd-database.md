# Phase 4 IPD Database Design (`007_phase4_ipd.sql`)

## Tables Added
- `dbo.IpdWards`, `dbo.IpdBeds`
- `dbo.IpdAdmissionCounters`, `dbo.IpdAdmissions`, `dbo.IpdBedOccupancyHistory`
- `dbo.IpdObservations`, `dbo.IpdProgressNotes`, `dbo.IpdProgressNoteRevisions`
- `dbo.IpdMedicineOrders`, `dbo.IpdAdministrationSchedules`, `dbo.IpdMedicationAdministrations`
- `dbo.IpdTransfers`, `dbo.IpdDischargeSummaries`
- `dbo.IpdChargeCategories`, `dbo.IpdCharges`

## Key Constraints & Indexes
- `UX_IpdAdmissions_ActivePatient`: prevents duplicate active admissions for the same patient.
- `UX_IpdAdmissions_ActiveBed`: prevents double-allocating an active bed.
- `UX_IpdMar_AdministeredSchedule`: prevents duplicate `ADMINISTERED` entries for a scheduled dose.
- `UX_IpdCharges_IdempotencyKey`: prevents duplicate daily bed charges (`BED:<admissionId>:<YYYY-MM-DD>`).
- All timestamps use `DATETIME2(3)` UTC; all currency amounts use `DECIMAL(18,2)`.

## Execution Order (Pending SQL Server Express Installation)
```powershell
sqlcmd -S localhost\SQLEXPRESS -E -d ClinicOnline_Test -i "database\sqlserver\007_phase4_ipd.sql"
```
(Run only after migrations `001` through `006` succeed on an isolated test database.)
