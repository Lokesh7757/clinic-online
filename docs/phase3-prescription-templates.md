# Phase 3 Prescription Templates

## Ownership & Authorization
- **`DOCTOR` scope:** Created and managed by the owning doctor (`OwnerDoctorId`). Clinic administrators may also manage them.
- **`CLINIC` scope:** Clinic-wide templates usable by all doctors in the clinic; created and modified only by `CLINIC_ADMIN`.
- Deactivation uses soft-deletion (`IsActive = 0`) so historical references remain intact.

## Safe Application Behavior
- Templates are reusable starting points, **never** autonomous medical decisions or diagnosis-to-prescription automation.
- Selecting a template inside `ConsultationWorkspace` populates editable draft fields (medicine items and default language if enabled).
- If draft items already exist, the doctor is prompted for confirmation before appending template items.
- Applying a template never auto-finalizes a prescription.
- Editing or deactivating a template never alters existing or finalized prescriptions.

## Categories
`GENERAL`, `FEVER`, `COLD_COUGH`, `GASTRIC`, `FOLLOW_UP`, `CUSTOM`.
