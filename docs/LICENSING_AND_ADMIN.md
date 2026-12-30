# Clinic Desk — Phase 8: Subscription, Licensing & Super Admin Setup

## Architecture Overview

Clinic Desk separates licensing from medical data into two isolated SQL Server databases:

1. **Central Licensing Database (`ClinicLicensing`)**
   - Used by the Super Admin Portal (`/admin/*`) and central licensing APIs (`/api/licensing/*`).
   - Stores only clinic identity, doctor credential hashes, subscription plans, renewals, HMAC-SHA256 activation key hashes, device activations, verification logs, and admin audit logs.
   - **Never** stores patient medical records.

2. **Local Clinic Desk Database (`ClinicManagement`)**
   - Remains completely local on the clinic computer.
   - Validates Ed25519-signed license entitlements offline using **only the public key** (`LICENSING_ED25519_PUBLIC_KEY_PEM`).
   - Never deletes local patient records when a subscription expires or is suspended.

---

## 1. Create & Migrate the Central Licensing Database

Create a database named `ClinicLicensing` in SQL Server Management Studio (SSMS) or `sqlcmd`, then execute:

```powershell
sqlcmd -S "localhost\SQLEXPRESS" -E -d ClinicLicensing -i E:\clinic\database\licensing-migrations\001_central_licensing.sql
```

This migration is idempotent and does **not** touch `ClinicManagement`.

---

## 2. Generate an Ed25519 Key Pair

Run once using Node.js:

```powershell
node -e "const crypto=require('crypto');const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');console.log('PUBLIC:\n'+publicKey.export({type:'spki',format:'pem'}));console.log('PRIVATE:\n'+privateKey.export({type:'pkcs8',format:'pem'}));"
```

Keep the **private key** exclusively on the central licensing server. Distribute **only the public key** to local Clinic Desk installations.

---

## 3. Environment Variables

Configure these in your `.env.local` (central server and/or local clinic PC as appropriate):

```env
# Central Licensing SQL Server (Super Admin & /api/licensing/*)
LICENSING_SQLSERVER_SERVER=localhost\SQLEXPRESS
LICENSING_SQLSERVER_DATABASE=ClinicLicensing
LICENSING_SQLSERVER_TRUST_SERVER_CERTIFICATE=true

# Secrets (use 32+ random characters in production)
ADMIN_SESSION_SECRET=<32+-char-random-secret>
LICENSING_KEY_PEPPER=<32+-char-random-pepper>

# Ed25519 Signing Keys (escape newlines as \n if single-line)
LICENSING_ED25519_PRIVATE_KEY_PEM="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
LICENSING_ED25519_PUBLIC_KEY_PEM="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"

# Local Clinic Desk Settings
LICENSING_API_URL=https://license.yourdomain.com
LICENSING_OFFLINE_GRACE_DAYS=7
# Optional custom path for cached signed license file
# LICENSE_CACHE_PATH=C:\ProgramData\ClinicDesk\license.json
```

---

## 4. Bootstrap the First Super Admin Account

There is intentionally **no public Super Admin signup page**. Create the first owner account from the CLI:

```powershell
$env:BOOTSTRAP_ADMIN_NAME="Clinic Desk Owner"
$env:BOOTSTRAP_ADMIN_EMAIL="owner@yourdomain.com"
$env:BOOTSTRAP_ADMIN_PASSWORD="StrongPassword#2026"
npx tsx scripts/bootstrap-super-admin.ts
```

Remove those shell environment variables immediately afterward.

---

## 5. Key Routes

| Area | Route | Purpose |
| --- | --- | --- |
| Super Admin Login | `/admin/login` | Separate HMAC-signed cookie session (8h TTL, lockout after 5 failed attempts) |
| Super Admin Dashboard | `/admin/dashboard` | Live subscription KPIs, expiring within 7 days, recent clinics & audits |
| Clinics Management | `/admin/clinics` | Search/filter clinics, provision clinic + doctor + key (shown once) |
| Clinic Detail | `/admin/clinics/[id]` | Renew, suspend/reactivate, regenerate key, revoke devices, history |
| Subscription Plans | `/admin/plans` | Create and view plans, durations, pricing, device limits |
| Audit Logs | `/admin/audit-logs` | View central admin audit log |
| Local Activation | `/activate` | Activate local Clinic Desk PC using activation key + email + password |

---

## 6. Security & Production Notes

- Always serve the central licensing API and Super Admin Portal over **HTTPS**.
- Raw activation keys (`CLINIC-XXXX-XXXX-XXXX-XXXX`) are returned **only once** at creation or regeneration; only an HMAC-SHA256 hash and masked prefix are stored in `ClinicLicensing`.
- Device limits are enforced transactionally with `SERIALIZABLE` isolation and `UPDLOCK, HOLDLOCK` hints.
- Local offline verification supports a 7-day grace period (configurable via `LICENSING_OFFLINE_GRACE_DAYS`) and rejects system clock rollbacks greater than 10 minutes.
