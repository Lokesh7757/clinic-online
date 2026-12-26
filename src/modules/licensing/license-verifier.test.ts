import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canonicalizeLicensePayload,
  verifySignedLicense,
  type SignedLicensePayload,
} from "@/modules/licensing/license-verifier";

function makeKeypair() {
  return generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
}

function signPayload(payload: SignedLicensePayload, privateKeyPem: string) {
  const canonical = canonicalizeLicensePayload(payload);
  const sig = sign(null, Buffer.from(canonical, "utf8"), privateKeyPem).toString("base64");
  return { payload, signature: sig };
}

const basePayload: SignedLicensePayload = {
  licenseId: "LIC-2026-0001",
  clinicCode: "SHRM1234",
  deviceIdentifier: "device-hash-01",
  status: "ACTIVE",
  activatedAt: "2026-12-01T00:00:00.000Z",
  expiresAt: "2027-12-01T00:00:00.000Z",
  issuedAt: "2026-12-26T00:00:00.000Z",
  maxDoctors: 3,
};

describe("Ed25519 signed license verification", () => {
  const { publicKey, privateKey } = makeKeypair();

  it("accepts a valid signed active license", () => {
    const envelope = signPayload(basePayload, privateKey);
    const result = verifySignedLicense(envelope, {
      publicKeyPem: publicKey,
      expectedClinicCode: "SHRM1234",
      expectedDeviceIdentifier: "device-hash-01",
      nowUtc: new Date("2026-12-26T09:00:00.000Z"),
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(result.valid).toBe(true);
    expect(result.allowRead).toBe(true);
    expect(result.allowWrite).toBe(true);
  });

  it("rejects a tampered license payload", () => {
    const envelope = signPayload(basePayload, privateKey);
    const tampered = { ...envelope, payload: { ...envelope.payload, maxDoctors: 99 } };
    const result = verifySignedLicense(tampered, {
      publicKeyPem: publicKey,
      expectedClinicCode: "SHRM1234",
      expectedDeviceIdentifier: "device-hash-01",
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("INVALID_SIGNATURE");
  });

  it("enforces read_only mode when expired", () => {
    const envelope = signPayload(basePayload, privateKey);
    const result = verifySignedLicense(envelope, {
      publicKeyPem: publicKey,
      expectedClinicCode: "SHRM1234",
      expectedDeviceIdentifier: "device-hash-01",
      nowUtc: new Date("2028-01-01T00:00:00.000Z"),
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(result.valid).toBe(false);
    expect(result.status).toBe("EXPIRED");
    expect(result.allowRead).toBe(true);
    expect(result.allowWrite).toBe(false);
  });

  it("rejects suspended and revoked licenses from writing", () => {
    const suspended = signPayload({ ...basePayload, status: "SUSPENDED" }, privateKey);
    expect(
      verifySignedLicense(suspended, {
        publicKeyPem: publicKey,
        expectedClinicCode: "SHRM1234",
        expectedDeviceIdentifier: "device-hash-01",
        offlineGraceDays: 7,
        expiryMode: "read_only",
      }).reason,
    ).toBe("LICENSE_SUSPENDED");

    const revoked = signPayload({ ...basePayload, status: "REVOKED" }, privateKey);
    expect(
      verifySignedLicense(revoked, {
        publicKeyPem: publicKey,
        expectedClinicCode: "SHRM1234",
        expectedDeviceIdentifier: "device-hash-01",
        offlineGraceDays: 7,
        expiryMode: "read_only",
      }).reason,
    ).toBe("LICENSE_REVOKED");
  });

  it("detects clock rollback when current time precedes last seen UTC", () => {
    const envelope = signPayload(basePayload, privateKey);
    const result = verifySignedLicense(envelope, {
      publicKeyPem: publicKey,
      expectedClinicCode: "SHRM1234",
      expectedDeviceIdentifier: "device-hash-01",
      nowUtc: new Date("2026-12-20T00:00:00.000Z"),
      lastSeenUtc: new Date("2026-12-26T00:00:00.000Z"),
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("CLOCK_ROLLBACK_DETECTED");
    expect(result.allowWrite).toBe(false);
  });

  it("blocks writes when offline grace period is exceeded", () => {
    const envelope = signPayload(basePayload, privateKey);
    const result = verifySignedLicense(envelope, {
      publicKeyPem: publicKey,
      expectedClinicCode: "SHRM1234",
      expectedDeviceIdentifier: "device-hash-01",
      nowUtc: new Date("2027-01-10T00:00:00.000Z"),
      lastVerifiedAt: new Date("2027-01-01T00:00:00.000Z"),
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("OFFLINE_GRACE_EXCEEDED");
    expect(result.allowRead).toBe(true);
    expect(result.allowWrite).toBe(false);
  });
});
