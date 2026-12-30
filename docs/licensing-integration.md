# Cloud Licensing Integration Boundary (Phase 1)

The **Cloud Licensing Service** is a separate service with its own database and Ed25519 **private signing key**. It **never receives** patient records, clinical notes, or prescription attachments.

## Local Verification Contract

- **Algorithm:** Ed25519 (`crypto.verify(null, canonicalPayload, publicKeyPem, signatureBytes)`).
- **Public Key:** Provided to the local clinic app via `LICENSE_PUBLIC_KEY_PEM` (base64 or PEM string). The private key must **never** be placed in the clinic repository or `.env`.
- **Canonical Payload:**
  ```json
  {
    "licenseId": "LIC-...",
    "clinicCode": "CLN-...",
    "deviceIdentifier": "sha256-machine-id",
    "status": "ACTIVE",
    "activatedAt": "2026-12-26T00:00:00.000Z",
    "expiresAt": "2027-12-26T00:00:00.000Z",
    "issuedAt": "2026-12-26T00:00:00.000Z",
    "maxDoctors": 5
  }
  ```
- **Envelope Stored in `LocalLicenseCache.SignedLicensePayload`:**
  `{ "payload": { ... }, "signature": "<base64-ed25519-signature>" }`

## Expected Cloud Service Endpoints (To Be Built Separately)

| Method & Path | Purpose | Notes |
| --- | --- | --- |
| `POST /v1/onboarding/applications` | Submit clinic registration metadata (no patient data) | Stores application in `PENDING` state |
| `POST /v1/licenses/activate` | Redeem activation key + device identifier | First activation records `activatedAt`; repeated calls must **never** reset `activatedAt` |
| `POST /v1/licenses/verify` | Periodic online status check | Returns freshly signed license payload (`ACTIVE`, `EXPIRED`, `SUSPENDED`, `REVOKED`) |
| `POST /v1/devices/replace` | Track device replacement | Marks old device `REPLACED`, registers new device |

## Offline Grace & Clock-Rollback Rules

- `LICENSE_OFFLINE_GRACE_DAYS` defaults to `7`.
- `LICENSE_EXPIRY_MODE` defaults to `read_only`: when expired, existing patient records remain viewable/exportable, while mutations are blocked.
- If `currentUtc < lastSeenUtc - 5 minutes`, the verifier flags `CLOCK_ROLLBACK_DETECTED` and fails closed until an online check succeeds.

## Important Security Note

Local verification uses a signed payload rather than a local boolean flag. However, if a user has local Windows Administrator control over the clinic computer, local licensing cannot be made completely tamper-proof.
