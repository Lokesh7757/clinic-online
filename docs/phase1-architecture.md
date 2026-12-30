# Phase 1 Architecture — General Physician Clinic Management System

## 1. Three-Component Production Topology

1. **Local Clinic Application (`clinic-online`, localhost)**
   - Next.js App Router (TypeScript strict mode), React 19, Tailwind CSS v4, shadcn/ui conventions, Lucide icons, React Hook Form, Zod.
   - Connects directly to **SQL Server Express** running on the clinic's local computer/LAN via `mssql` (Tedious driver).
   - Stores prescription image attachments on the clinic's **local protected filesystem** (`UPLOAD_STORAGE_ROOT`), with metadata and SHA-256 hashes in SQL Server.
   - Patient records, notes, and attachments **never leave the clinic infrastructure**.

2. **Cloud Licensing Service (separate repository/deployment, Phase 1 boundary only)**
   - Hosts its own database and Ed25519 **private signing key**.
   - Handles clinic application review/approval, activation key issuance, license activation/renewal/expiry/suspension/revocation, and device registration.
   - **Never receives** patient records, consultations, notes, or medical attachments.
   - In Phase 1, this repository provides the local verification library (`src/modules/licensing/`), database cache tables (`LocalDeviceRegistration`, `LocalLicenseCache`), and HTTP client interface.

3. **Vercel Demo Application (separate deployment)**
   - Uses synthetic data only, no production credentials, and no connection to any clinic's private SQL Server.
   - Legacy MongoDB/Mongoose files remain untouched in `src/models/`, `src/lib/mongodb.ts`, `src/lib/transaction.ts`, and `scripts/` for reference/demo separation.

## 2. Layering & Module Boundaries

- `src/app/` — App Router pages, layouts, and thin API route handlers.
- `src/components/` — Reusable UI primitives (`ui/`), shell layout (`layout/`), and domain widgets.
- `src/lib/` — Infrastructure utilities:
  - `db/sqlserver.ts` — Cached `mssql` connection pool & transaction helper (`withSqlTransaction`).
  - `auth/password.ts` — Argon2id / bcryptjs password hashing abstraction with password policy validation.
  - `security/rate-limit.ts` — In-memory sliding-window login rate limiter (local single-node).
  - `security/crypto.ts` — Ed25519 license verification, SHA-256 file hashing, opaque token hashing.
  - `storage/file-storage.ts` — Abstract `FileStorageProvider` + `LocalFilesystemStorageProvider`.
  - `validation/` — Shared Zod schemas (Indian phone, pincode, onboarding, auth, patient, notes, attachments, licensing).
- `src/server/`:
  - `policies/patient-policy.ts` — Centralized clinic membership, role, and doctor-ownership authorization.
  - `repositories/` — Parameterized SQL Server data access interfaces and SQL Server implementations.
  - `services/` — Business logic, transactions, and audit logging.
- `src/modules/` — Domain-specific UI components and licensing adapter interfaces.

## 3. Confirmed Phase 1 Decisions

- **SQL Server Express:** Schema, migrations, and repository layer are built now; live SQL Server connection tests and backup script execution await local SQL Server Express installation.
- **MongoDB Preservation:** Existing MongoDB/Mongoose models and helpers remain intact and unmodified.
- **Clinic Admin Patient Access Policy:** Default policy is `CLINIC_ADMIN_PATIENT_ACCESS=full` (Clinic Admin can access all patient records **within their own clinic**). The policy layer also supports `read_demographics` and `none` so this can be tightened via environment configuration without code changes.
- **Doctor-Wise Data Isolation:** Standard `DOCTOR` accounts can access only patients where `OwnerDoctorId = user.id` AND `ClinicId = user.clinicId`. Enforced in both policy checks and SQL `WHERE` clauses.
- **Cross-Clinic Isolation:** No role (except a future separate cloud admin portal) can access records from another `ClinicId`.
- **Approval vs. Activation:** Clinic onboarding creates records in `PENDING` status. Activation keys are accepted only after approval and verified via Ed25519 signature.
- **License Expiry Policy:** Configurable via `LICENSE_EXPIRY_MODE` (`read_only` default: expired clinics can still view/export existing patient records but cannot create/mutate new records; `grace_full` or `locked` also supported).

## 4. Known Local-Device Security Limitations

- On a single clinic PC where the operator holds local Windows Administrator privileges, no local application can guarantee absolute tamper resistance against database/filesystem/clock modification.
- Offline clock-rollback detection compares the current UTC clock against `LocalLicenseCache.LastVerifiedAt` and audit timestamps, which catches accidental or casual clock rollbacks but is not a hardware TPM guarantee.
- Password hashing uses `bcryptjs` (cost 12) as a portable fallback when native `argon2` binaries are unavailable; `argon2id` is recommended once native build tools are provisioned on the target clinic host.
- Local rate limiting is in-memory per Node.js process, which fits a single-node localhost clinic deployment.

## 5. Planned Future Modules (Out of Scope for Phase 1)

- OPD Queue & Token Allocation
- Structured Consultations & Vitals
- Prescription Generation & Multilingual Printing
- Medicine Inventory & Batch Dispensing
- Billing, Invoices & Payments
- IPD Management
