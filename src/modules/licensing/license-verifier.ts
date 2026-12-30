import { z } from "zod";
import { verifyEd25519Signature } from "@/lib/security/crypto";
import type { LicenseStatus } from "@/types/phase1";

export const licensePayloadSchema = z.object({
  licenseId: z.string().min(1),
  clinicCode: z.string().min(1),
  deviceIdentifier: z.string().min(1),
  status: z.enum(["PENDING", "ACTIVE", "EXPIRED", "SUSPENDED", "REVOKED"]),
  activatedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  issuedAt: z.string().datetime(),
  maxDoctors: z.number().int().positive(),
});

export type SignedLicensePayload = z.infer<typeof licensePayloadSchema>;

export const signedLicenseEnvelopeSchema = z.object({
  payload: licensePayloadSchema,
  signature: z.string().min(1),
});

export type SignedLicenseEnvelope = z.infer<typeof signedLicenseEnvelopeSchema>;

export type LicenseExpiryMode = "read_only" | "grace_full" | "locked";

export interface LicenseVerificationOptions {
  publicKeyPem: string;
  expectedClinicCode: string;
  expectedDeviceIdentifier: string;
  nowUtc?: Date;
  lastSeenUtc?: Date | null;
  lastVerifiedAt?: Date | null;
  offlineGraceDays: number;
  expiryMode: LicenseExpiryMode;
}

export interface LicenseVerificationResult {
  valid: boolean;
  status: LicenseStatus;
  reason?:
    | "INVALID_ENVELOPE"
    | "INVALID_SIGNATURE"
    | "CLINIC_MISMATCH"
    | "DEVICE_MISMATCH"
    | "CLOCK_ROLLBACK_DETECTED"
    | "LICENSE_SUSPENDED"
    | "LICENSE_REVOKED"
    | "LICENSE_EXPIRED"
    | "OFFLINE_GRACE_EXCEEDED"
    | "LICENSE_PENDING";
  allowRead: boolean;
  allowWrite: boolean;
  inOfflineGrace: boolean;
  payload?: SignedLicensePayload;
}

const CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

export function canonicalizeLicensePayload(payload: SignedLicensePayload): string {
  return JSON.stringify({
    licenseId: payload.licenseId,
    clinicCode: payload.clinicCode,
    deviceIdentifier: payload.deviceIdentifier,
    status: payload.status,
    activatedAt: payload.activatedAt,
    expiresAt: payload.expiresAt,
    issuedAt: payload.issuedAt,
    maxDoctors: payload.maxDoctors,
  });
}

export function verifySignedLicense(
  rawEnvelope: unknown,
  options: LicenseVerificationOptions,
): LicenseVerificationResult {
  const parsed = signedLicenseEnvelopeSchema.safeParse(rawEnvelope);
  if (!parsed.success) {
    return {
      valid: false,
      status: "PENDING",
      reason: "INVALID_ENVELOPE",
      allowRead: false,
      allowWrite: false,
      inOfflineGrace: false,
    };
  }

  const { payload, signature } = parsed.data;
  const canonical = canonicalizeLicensePayload(payload);
  const sigValid = verifyEd25519Signature(canonical, signature, options.publicKeyPem);
  if (!sigValid) {
    return {
      valid: false,
      status: "REVOKED",
      reason: "INVALID_SIGNATURE",
      allowRead: false,
      allowWrite: false,
      inOfflineGrace: false,
    };
  }

  if (payload.clinicCode !== options.expectedClinicCode) {
    return {
      valid: false,
      status: "REVOKED",
      reason: "CLINIC_MISMATCH",
      allowRead: false,
      allowWrite: false,
      inOfflineGrace: false,
    };
  }

  if (payload.deviceIdentifier !== options.expectedDeviceIdentifier) {
    return {
      valid: false,
      status: "REVOKED",
      reason: "DEVICE_MISMATCH",
      allowRead: false,
      allowWrite: false,
      inOfflineGrace: false,
    };
  }

  const now = options.nowUtc ?? new Date();
  if (options.lastSeenUtc && now.getTime() < options.lastSeenUtc.getTime() - CLOCK_SKEW_TOLERANCE_MS) {
    return {
      valid: false,
      status: payload.status,
      reason: "CLOCK_ROLLBACK_DETECTED",
      allowRead: true,
      allowWrite: false,
      inOfflineGrace: false,
      payload,
    };
  }

  if (payload.status === "REVOKED") {
    return {
      valid: false,
      status: "REVOKED",
      reason: "LICENSE_REVOKED",
      allowRead: true,
      allowWrite: false,
      inOfflineGrace: false,
      payload,
    };
  }

  if (payload.status === "SUSPENDED") {
    return {
      valid: false,
      status: "SUSPENDED",
      reason: "LICENSE_SUSPENDED",
      allowRead: true,
      allowWrite: false,
      inOfflineGrace: false,
      payload,
    };
  }

  if (payload.status === "PENDING") {
    return {
      valid: false,
      status: "PENDING",
      reason: "LICENSE_PENDING",
      allowRead: false,
      allowWrite: false,
      inOfflineGrace: false,
      payload,
    };
  }

  const expiresAt = new Date(payload.expiresAt);
  if (payload.status === "EXPIRED" || now.getTime() > expiresAt.getTime()) {
    return {
      valid: false,
      status: "EXPIRED",
      reason: "LICENSE_EXPIRED",
      allowRead: options.expiryMode !== "locked",
      allowWrite: options.expiryMode === "grace_full",
      inOfflineGrace: false,
      payload,
    };
  }

  if (options.lastVerifiedAt) {
    const offlineMs = now.getTime() - options.lastVerifiedAt.getTime();
    const graceLimitMs = options.offlineGraceDays * 24 * 60 * 60 * 1000;
    if (offlineMs > graceLimitMs) {
      return {
        valid: false,
        status: "ACTIVE",
        reason: "OFFLINE_GRACE_EXCEEDED",
        allowRead: true,
        allowWrite: false,
        inOfflineGrace: false,
        payload,
      };
    }
    return {
      valid: true,
      status: "ACTIVE",
      allowRead: true,
      allowWrite: true,
      inOfflineGrace: offlineMs > 24 * 60 * 60 * 1000,
      payload,
    };
  }

  return {
    valid: true,
    status: "ACTIVE",
    allowRead: true,
    allowWrite: true,
    inOfflineGrace: false,
    payload,
  };
}
