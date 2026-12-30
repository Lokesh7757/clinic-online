import { describe, expect, it } from "vitest";
import {
  evaluateLicenseEntitlement,
  generateActivationKey,
  generateEd25519KeyPair,
  getExpiryNotificationLevel,
  hashActivationKey,
  normalizeActivationKey,
  signLicenseEntitlement,
  verifyLicenseEnvelope,
  type LicenseEntitlementPayload,
} from "./crypto";
import { createAdminSessionToken, verifyAdminSessionToken } from "./admin-auth";
import { checkRateLimit } from "./rate-limit";

const DAY_MS = 86_400_000;

function makePayload(overrides: Partial<LicenseEntitlementPayload> = {}): LicenseEntitlementPayload {
  const now = Date.now();
  return {
    licenseId: "lic-1",
    clinicId: "101",
    clinicName: "Test Care Clinic",
    deviceId: "device-uuid-1234567890",
    planName: "Annual Standard",
    startDate: new Date(now - DAY_MS).toISOString(),
    expiryDate: new Date(now + 30 * DAY_MS).toISOString(),
    permittedModules: ["patients", "opd", "billing"],
    maxDevices: 2,
    issuedAt: new Date(now).toISOString(),
    version: 1,
    ...overrides,
  };
}

describe("Activation keys", () => {
  it("generates formatted unique activation keys", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const { rawKey, prefix } = generateActivationKey();
      expect(rawKey).toMatch(/^CLINIC-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      expect(prefix).toMatch(/^CLINIC-[A-HJ-NP-Z2-9]{4}-\*{4}$/);
      expect(seen.has(rawKey)).toBe(false);
      seen.add(rawKey);
    }
  });

  it("normalizes and hashes keys deterministically with pepper", () => {
    const hashA = hashActivationKey("clinic-abcd-efgh-jklm-npqr", "test-pepper");
    const hashB = hashActivationKey("  CLINIC-ABCD-EFGH-JKLM-NPQR  ", "test-pepper");
    const hashC = hashActivationKey("CLINIC-ABCD-EFGH-JKLM-NPQR", "different-pepper");

    expect(normalizeActivationKey("  clinic-abcd efgh ")).toBe("CLINIC-ABCDEFGH");
    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashC);
  });
});

describe("Ed25519 license signing & evaluation", () => {
  const { publicKeyPem, privateKeyPem } = generateEd25519KeyPair();

  it("signs and verifies a valid entitlement envelope", () => {
    const payload = makePayload();
    const envelope = signLicenseEntitlement(payload, privateKeyPem);
    expect(verifyLicenseEnvelope(envelope, publicKeyPem)).toBe(true);
  });

  it("rejects tampered payloads", () => {
    const payload = makePayload();
    const envelope = signLicenseEntitlement(payload, privateKeyPem);
    const tampered = {
      ...envelope,
      payload: {
        ...envelope.payload,
        expiryDate: new Date(Date.now() + 365 * DAY_MS).toISOString(),
      },
    };
    expect(verifyLicenseEnvelope(tampered, publicKeyPem)).toBe(false);

    const evaluation = evaluateLicenseEntitlement({
      envelope: tampered,
      publicKeyPem,
      expectedDeviceId: payload.deviceId,
      isOnlineVerified: true,
    });
    expect(evaluation.allowed).toBe(false);
    expect(evaluation.status).toBe("INVALID_SIGNATURE");
  });

  it("rejects mismatched device IDs", () => {
    const payload = makePayload();
    const envelope = signLicenseEntitlement(payload, privateKeyPem);
    const result = evaluateLicenseEntitlement({
      envelope,
      publicKeyPem,
      expectedDeviceId: "another-device-0987654321",
      isOnlineVerified: true,
    });
    expect(result.allowed).toBe(false);
    expect(result.status).toBe("DEVICE_MISMATCH");
  });

  it("detects system clock rollback > 10 minutes", () => {
    const now = new Date();
    const payload = makePayload({
      startDate: new Date(now.getTime() - 2 * DAY_MS).toISOString(),
      expiryDate: new Date(now.getTime() + 10 * DAY_MS).toISOString(),
    });
    const envelope = signLicenseEntitlement(payload, privateKeyPem);
    const result = evaluateLicenseEntitlement({
      envelope,
      publicKeyPem,
      expectedDeviceId: payload.deviceId,
      now,
      lastSeenClockIso: new Date(now.getTime() + 30 * 60_000).toISOString(),
      isOnlineVerified: false,
    });
    expect(result.allowed).toBe(false);
    expect(result.status).toBe("CLOCK_ROLLBACK");
  });

  it("allows offline use within 7-day grace window and blocks after", () => {
    const now = new Date();
    const payload = makePayload({
      startDate: new Date(now.getTime() - 10 * DAY_MS).toISOString(),
      expiryDate: new Date(now.getTime() + 20 * DAY_MS).toISOString(),
    });
    const envelope = signLicenseEntitlement(payload, privateKeyPem);

    const withinGrace = evaluateLicenseEntitlement({
      envelope,
      publicKeyPem,
      expectedDeviceId: payload.deviceId,
      now,
      lastVerifiedAtIso: new Date(now.getTime() - 3 * DAY_MS).toISOString(),
      offlineGraceDays: 7,
      isOnlineVerified: false,
    });
    expect(withinGrace.allowed).toBe(true);
    expect(withinGrace.status).toBe("VALID_OFFLINE_GRACE");

    const afterGrace = evaluateLicenseEntitlement({
      envelope,
      publicKeyPem,
      expectedDeviceId: payload.deviceId,
      now,
      lastVerifiedAtIso: new Date(now.getTime() - 8 * DAY_MS).toISOString(),
      offlineGraceDays: 7,
      isOnlineVerified: false,
    });
    expect(afterGrace.allowed).toBe(false);
    expect(afterGrace.status).toBe("GRACE_EXPIRED");
  });

  it("handles scheduled and expired subscriptions", () => {
    const now = new Date();

    const scheduledPayload = makePayload({
      startDate: new Date(now.getTime() + 5 * DAY_MS).toISOString(),
      expiryDate: new Date(now.getTime() + 35 * DAY_MS).toISOString(),
    });
    const scheduledRes = evaluateLicenseEntitlement({
      envelope: signLicenseEntitlement(scheduledPayload, privateKeyPem),
      publicKeyPem,
      expectedDeviceId: scheduledPayload.deviceId,
      now,
      isOnlineVerified: true,
    });
    expect(scheduledRes.allowed).toBe(false);
    expect(scheduledRes.status).toBe("SCHEDULED");

    const expiredPayload = makePayload({
      startDate: new Date(now.getTime() - 40 * DAY_MS).toISOString(),
      expiryDate: new Date(now.getTime() - 2 * DAY_MS).toISOString(),
    });
    const expiredRes = evaluateLicenseEntitlement({
      envelope: signLicenseEntitlement(expiredPayload, privateKeyPem),
      publicKeyPem,
      expectedDeviceId: expiredPayload.deviceId,
      now,
      isOnlineVerified: true,
    });
    expect(expiredRes.allowed).toBe(false);
    expect(expiredRes.status).toBe("EXPIRED");
    expect(expiredRes.notificationLevel).toBe("EXPIRED");
  });

  it("maps remaining days to notification levels", () => {
    expect(getExpiryNotificationLevel(45)).toBeNull();
    expect(getExpiryNotificationLevel(30)).toBe("30_DAYS");
    expect(getExpiryNotificationLevel(15)).toBe("15_DAYS");
    expect(getExpiryNotificationLevel(7)).toBe("7_DAYS");
    expect(getExpiryNotificationLevel(3)).toBe("3_DAYS");
    expect(getExpiryNotificationLevel(1)).toBe("1_DAY");
    expect(getExpiryNotificationLevel(-1)).toBe("EXPIRED");
  });
});

describe("Admin session tokens & rate limiting", () => {
  it("creates, verifies, and rejects tampered admin session tokens", () => {
    process.env.ADMIN_SESSION_SECRET = "a-very-long-test-secret-for-admin-session-tokens-12345";
    const token = createAdminSessionToken({
      adminId: "1",
      email: "admin@example.com",
      name: "Owner",
      role: "SUPER_ADMIN",
    });

    const verified = verifyAdminSessionToken(token);
    expect(verified?.adminId).toBe("1");
    expect(verified?.role).toBe("SUPER_ADMIN");

    const [body, sig] = token.split(".");
    expect(verifyAdminSessionToken(`${body}.bad${sig?.slice(3)}`)).toBeNull();
    expect(verifyAdminSessionToken(undefined)).toBeNull();
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-bucket-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000)).toBe(true);
    expect(checkRateLimit(key, 2, 10_000)).toBe(true);
    expect(checkRateLimit(key, 2, 10_000)).toBe(false);
  });
});
