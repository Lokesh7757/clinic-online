# Phase 5 Production Architecture

## Three Separate Environments

1. **Local Clinic Application (Windows 10/11 x64):**
   - Next.js App Router + Node.js (`>=20.19.0`) + SQL Server Express + local filesystem attachments (`C:\ProgramData\ClinicManagement\`).
   - All patient demographics, consultations, prescriptions, IPD records, billing, and attachments remain strictly on the clinic's local machine.
   - Continues operating offline during internet outages within the configured `LICENSE_OFFLINE_GRACE_DAYS` window.
   - Never falls back silently to MongoDB or SQLite if SQL Server Express is unreachable.
2. **Cloud Licensing Service (Separate Deployment):**
   - Manages clinic registration, approval, license issuance, activation, renewal, device binding/replacement, expiry, suspension, and revocation.
   - Holds the Ed25519 **private signing key**. The local clinic app holds only the **public verification key**.
   - Receives license metadata only — never patient names, phone numbers, diagnoses, prescriptions, notes, attachments, or billing data.
3. **Vercel Demo Application (Synthetic Data Only):**
   - Completely isolated from local clinic SQL Server databases. Uses synthetic demo data only.

## Directory Separation (Windows)

- **Application Binaries:** `C:\Program Files\ClinicManagement\app\`
- **Persistent Clinic Data:** `C:\ProgramData\ClinicManagement\`
  - `data\`
  - `attachments\`
  - `backups\`
  - `logs\`
  - `config\.env.production`

Upgrades and uninstalls replace or remove application binaries only and **never** delete `C:\ProgramData\ClinicManagement\`.
