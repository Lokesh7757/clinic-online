# Cloud Licensing Service Architecture (Phase 5)

> **Verification Status:** Local Ed25519 verifier and HTTP client boundary are **implemented and offline-tested**. External Cloud Licensing Service deployment is **PENDING**.

## Isolation Principles

- Separate cloud service with its own database and API.
- **Private Ed25519 signing key** resides ONLY on the Cloud Licensing Service.
- Local clinic application holds ONLY `LICENSE_PUBLIC_KEY_PEM`.
- **Zero clinical/patient data exchange.** Only license metadata is allowed:
  `clinicCode`, `licenseId`, `deviceIdentifier`, `status`, `activatedAt`, `expiresAt`, `issuedAt`, `maxDoctors`.

## Supported License States

- `PENDING` — Awaiting registration approval / activation.
- `ACTIVE` — Valid signature, matching clinic & device, within expiry & grace period.
- `EXPIRED` — Past `expiresAt`. Governed by `LICENSE_EXPIRY_MODE` (`read_only` default: patient records remain readable/exportable; never deleted).
- `SUSPENDED` — Temporarily paused by administrator (read-only).
- `REVOKED` — Permanently revoked (read-only, mutations blocked).

## Security & Offline Rules

- First activation establishes `activatedAt`; repeat activation **must never** reset the subscription start date.
- `LICENSE_OFFLINE_GRACE_DAYS` (default `7`) allows uninterrupted offline clinic operation during internet outages.
- Clock rollback detection (`5 min` skew tolerance) flags `CLOCK_ROLLBACK_DETECTED` and blocks writes until online verification succeeds.
- Unconfigured environments fail explicitly with `503 LICENSING_SERVICE_NOT_CONFIGURED` — no fake or hardcoded production licenses exist.
