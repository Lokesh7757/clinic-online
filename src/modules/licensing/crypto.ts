import crypto from "node:crypto";

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars (no 0/O/1/I)
const MS_PER_DAY = 86_400_000;

export interface LicenseEntitlementPayload {
  licenseId: string;
  clinicId: string;
  clinicName: string;
  deviceId: string;
  planName: string;
  startDate: string; // ISO UTC
  expiryDate: string; // ISO UTC
  permittedModules: string[];
  maxDevices: number;
  issuedAt: string; // ISO UTC
  version: number;
}

export interface SignedLicenseEnvelope {
  payload: LicenseEntitlementPayload;
  signature: string; // base64 Ed25519 signature over canonical JSON payload
}

export type LicenseValidationStatus =
  | "VALID"
  | "VALID_OFFLINE_GRACE"
  | "INVALID_SIGNATURE"
  | "SCHEDULED"
  | "EXPIRED"
  | "GRACE_EXPIRED"
  | "CLOCK_ROLLBACK"
  | "DEVICE_MISMATCH";

export interface LicenseEvaluationResult {
  allowed: boolean;
  status: LicenseValidationStatus;
  remainingDays: number;
  graceDaysRemaining: number;
  message: string;
  notificationLevel: "30_DAYS" | "15_DAYS" | "7_DAYS" | "3_DAYS" | "1_DAY" | "EXPIRED" | null;
}

/**
 * Generates a high-entropy activation key formatted as CLINIC-XXXX-XXXX-XXXX-XXXX
 * (16 chars from 32-char alphabet => 80 bits, or 20 chars => 100 bits).
 */
export function generateActivationKey(): { rawKey: string; prefix: string } {
  const groups = 4;
  const groupLen = 4;
  const bytes = crypto.randomBytes(groups * groupLen);
  const parts: string[] = [];

  for (let g = 0; g < groups; g += 1) {
    let chunk = "";
    for (let i = 0; i < groupLen; i += 1) {
      chunk += KEY_ALPHABET[bytes[g * groupLen + i]! % KEY_ALPHABET.length];
    }
    parts.push(chunk);
  }

  const rawKey = `CLINIC-${parts.join("-")}`;
  return {
    rawKey,
    prefix: `CLINIC-${parts[0]}-****`,
  };
}

export function normalizeActivationKey(rawKey: string): string {
  return rawKey.trim().toUpperCase().replace(/\s+/g, "");
}

export function hashActivationKey(rawKey: string, pepper?: string): string {
  const secret = pepper ?? process.env.LICENSING_KEY_PEPPER ?? process.env.AUTH_SECRET ?? "";
  const normalized = normalizeActivationKey(rawKey);
  if (secret) {
    return crypto.createHmac("sha256", secret).update(normalized, "utf8").digest("hex");
  }
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

export function generateEd25519KeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  };
}

function canonicalPayloadJson(payload: LicenseEntitlementPayload): string {
  const ordered = {
    clinicId: payload.clinicId,
    clinicName: payload.clinicName,
    deviceId: payload.deviceId,
    expiryDate: payload.expiryDate,
    issuedAt: payload.issuedAt,
    licenseId: payload.licenseId,
    maxDevices: payload.maxDevices,
    permittedModules: [...payload.permittedModules].sort(),
    planName: payload.planName,
    startDate: payload.startDate,
    version: payload.version,
  };
  return JSON.stringify(ordered);
}

export function signLicenseEntitlement(
  payload: LicenseEntitlementPayload,
  privateKeyPem: string,
): SignedLicenseEnvelope {
  const data = Buffer.from(canonicalPayloadJson(payload), "utf8");
  const key = crypto.createPrivateKey(privateKeyPem);
  const signature = crypto.sign(null, data, key).toString("base64");
  return { payload, signature };
}

export function verifyLicenseEnvelope(
  envelope: SignedLicenseEnvelope,
  publicKeyPem: string,
): boolean {
  try {
    if (!envelope?.payload || typeof envelope.signature !== "string") return false;
    const data = Buffer.from(canonicalPayloadJson(envelope.payload), "utf8");
    const sig = Buffer.from(envelope.signature, "base64");
    const key = crypto.createPublicKey(publicKeyPem);
    return crypto.verify(null, data, key, sig);
  } catch {
    return false;
  }
}

export function getExpiryNotificationLevel(
  remainingDays: number,
): LicenseEvaluationResult["notificationLevel"] {
  if (remainingDays < 0) return "EXPIRED";
  if (remainingDays <= 1) return "1_DAY";
  if (remainingDays <= 3) return "3_DAYS";
  if (remainingDays <= 7) return "7_DAYS";
  if (remainingDays <= 15) return "15_DAYS";
  if (remainingDays <= 30) return "30_DAYS";
  return null;
}

export function evaluateLicenseEntitlement(params: {
  envelope: SignedLicenseEnvelope;
  publicKeyPem: string;
  expectedDeviceId: string;
  now?: Date;
  lastVerifiedAtIso?: string | null;
  lastSeenClockIso?: string | null;
  offlineGraceDays?: number;
  isOnlineVerified?: boolean;
}): LicenseEvaluationResult {
  const now = params.now ?? new Date();
  const offlineGraceDays = params.offlineGraceDays ?? 7;

  if (!verifyLicenseEnvelope(params.envelope, params.publicKeyPem)) {
    return {
      allowed: false,
      status: "INVALID_SIGNATURE",
      remainingDays: 0,
      graceDaysRemaining: 0,
      message: "License signature is invalid or has been modified.",
      notificationLevel: null,
    };
  }

  const { payload } = params.envelope;
  if (payload.deviceId !== params.expectedDeviceId) {
    return {
      allowed: false,
      status: "DEVICE_MISMATCH",
      remainingDays: 0,
      graceDaysRemaining: 0,
      message: "This license entitlement is bound to a different device.",
      notificationLevel: null,
    };
  }

  // Detect suspicious system-clock rollback (> 10 minutes backward)
  if (params.lastSeenClockIso) {
    const lastSeen = new Date(params.lastSeenClockIso);
    if (!Number.isNaN(lastSeen.getTime()) && now.getTime() + 10 * 60_000 < lastSeen.getTime()) {
      return {
        allowed: false,
        status: "CLOCK_ROLLBACK",
        remainingDays: 0,
        graceDaysRemaining: 0,
        message: "System clock rollback detected. Connect to the internet to verify your license.",
        notificationLevel: null,
      };
    }
  }

  const startMs = new Date(payload.startDate).getTime();
  const expiryMs = new Date(payload.expiryDate).getTime();
  const nowMs = now.getTime();

  if (nowMs < startMs) {
    return {
      allowed: false,
      status: "SCHEDULED",
      remainingDays: Math.ceil((expiryMs - nowMs) / MS_PER_DAY),
      graceDaysRemaining: 0,
      message: `Your subscription is scheduled to begin on ${payload.startDate.slice(0, 10)}.`,
      notificationLevel: null,
    };
  }

  const remainingDays = Math.ceil((expiryMs - nowMs) / MS_PER_DAY);
  if (nowMs > expiryMs) {
    return {
      allowed: false,
      status: "EXPIRED",
      remainingDays: -1,
      graceDaysRemaining: 0,
      message: "Your subscription has expired. Renew your plan to resume clinic operations. Local patient records remain safe.",
      notificationLevel: "EXPIRED",
    };
  }

  // Check offline grace window when not verified online in this check
  if (!params.isOnlineVerified) {
    const anchorIso = params.lastVerifiedAtIso ?? payload.issuedAt;
    const anchorMs = new Date(anchorIso).getTime();
    const offlineDaysElapsed = Math.max(0, (nowMs - anchorMs) / MS_PER_DAY);
    const graceDaysRemaining = Math.max(0, Math.ceil(offlineGraceDays - offlineDaysElapsed));

    if (offlineDaysElapsed > offlineGraceDays) {
      return {
        allowed: false,
        status: "GRACE_EXPIRED",
        remainingDays,
        graceDaysRemaining: 0,
        message: "Offline grace period expired. Connect to the internet to verify your subscription.",
        notificationLevel: getExpiryNotificationLevel(remainingDays),
      };
    }

    return {
      allowed: true,
      status: "VALID_OFFLINE_GRACE",
      remainingDays,
      graceDaysRemaining,
      message: "Active (offline grace mode).",
      notificationLevel: getExpiryNotificationLevel(remainingDays),
    };
  }

  return {
    allowed: true,
    status: "VALID",
    remainingDays,
    graceDaysRemaining: offlineGraceDays,
    message: "Active.",
    notificationLevel: getExpiryNotificationLevel(remainingDays),
  };
}
