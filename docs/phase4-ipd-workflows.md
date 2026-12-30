# Phase 4 IPD Clinical & Operational Workflows

## Admission Lifecycle
`ADMITTED` → `UNDER_TREATMENT` → `READY_FOR_DISCHARGE` → `DISCHARGED` (or `CANCELLED` prior to discharge).
- Terminal states (`DISCHARGED`, `CANCELLED`) cannot be reopened directly.
- Filtered unique SQL indexes prevent a patient from having two active admissions and prevent two active admissions from occupying the same bed.

## Daily Clinical Monitoring
- Supports multiple vitals/observation entries per day (`dbo.IpdObservations`).
- Progress notes (`DOCTOR_PROGRESS`, `NURSING`, `OBSERVATION`) use versioned amendment history (`dbo.IpdProgressNoteRevisions`) with mandatory reasons so completed notes are never silently overwritten.

## Medicine Orders & MAR
- Supports `QD`, `BID`, `TID`, `QID`, `EVERY_N_HOURS`, `PRN`, and `ONCE` schedules.
- Never invents arbitrary clock times for `PRN` orders.
- Discontinued orders require a reason and reject new administration records.
- MAR never auto-marks doses as `ADMINISTERED`; a unique filtered index prevents duplicate administration of the same scheduled dose; `MISSED`, `HELD`, and `REFUSED` require explicit reasons.
- Creating an order does **not** deduct inventory stock; stock deduction follows explicit dispensing batches.

## Transfers & Discharge
- Transfers lock both the admission and destination bed atomically, release the previous bed, occupy the new bed, close the previous occupancy row, and insert transfer/occupancy history.
- Discharge requires final diagnosis and summary text, computes unpaid IPD charges using integer-paise math, releases the bed atomically, and preserves all clinical/MAR history.
