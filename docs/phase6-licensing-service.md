# Phase 6 Cloud Licensing Service Documentation

> **Status:** Domain engine, strict schemas, Ed25519 signing, and offline interoperability tests are **COMPLETED / OFFLINE TESTED**. Independent cloud hosting/deployment is **PENDING**.

## Modules Implemented (`src/modules/licensing-service/`)

- `schemas.ts`: Strict Zod schemas (`.strict()`) for clinic application submission, license creation, activation, device replacement, and license verification. Any unapproved fields (e.g., `patientName`) are rejected.
- `signing.ts`: Server-side Ed25519 key pair generation and canonical JSON payload signing (`privateKeyPem` resides exclusively on the licensing server).
- `service.ts`: `CloudLicensingService` supporting:
  - Clinic registration (`PENDING`) and admin `APPROVED` / `REJECTED` review.
  - License issuance with hashed activation keys (`sha256Hex` + `safeEqualHex`).
  - Idempotent activation — **first activation** establishes `activatedAt` and `expiresAt`; repeat activations never reset dates.
  - Device registration, binding, `maxDevices` enforcement, replacement, and old-device deactivation.
  - Subscription renewal, suspension, revocation, and full admin audit logging.

## Exact Data Exchanged

| Endpoint | Payload Fields Allowed |
| --- | --- |
| `POST /v1/onboarding/applications` | `clinicCode`, `clinicName`, `city`, `state`, `country`, `contactEmail` |
| `POST /v1/licenses/activate` | `clinicCode`, `activationKey`, `deviceIdentifier`, `deviceName` |
| `POST /v1/licenses/verify` | `licenseId`, `clinicCode`, `deviceIdentifier` |
| `POST /v1/devices/replace` | `licenseId`, `oldDeviceIdentifier`, `newDeviceIdentifier`, `newDeviceName`, `reason` |

**Never Exchanged:** Patient names, phone numbers, consultations, prescriptions, clinical notes, attachments, or invoices.
