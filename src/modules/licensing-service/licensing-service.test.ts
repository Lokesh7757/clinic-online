import { describe, expect, it } from "vitest";
import { verifySignedLicense } from "@/modules/licensing/license-verifier";
import { CloudLicensingService } from "@/modules/licensing-service/service";
import { generateLicensingKeyPair } from "@/modules/licensing-service/signing";

describe("Phase 6 — Cloud Licensing Service End-to-End (Isolated Offline)", () => {
  const admin = { adminId: "adm_01", role: "LICENSING_ADMIN" as const };

  it("handles registration, approval, idempotent activation, local Ed25519 verification, and device replacement", () => {
    const keys = generateLicensingKeyPair();
    const service = new CloudLicensingService(keys.privateKeyPem);

    const app = service.submitApplication({
      clinicCode: "CLN-NASHIK-01",
      clinicName: "Sai General Clinic",
      city: "Nashik",
      state: "Maharashtra",
      country: "India",
      contactEmail: "admin@saiclinic.example",
    });
    expect(app.status).toBe("PENDING");

    const approved = service.reviewApplication(admin, app.applicationId, "APPROVED");
    expect(approved.status).toBe("APPROVED");

    const created = service.createLicense(
      admin,
      {
        clinicCode: "CLN-NASHIK-01",
        durationDays: 365,
        maxDoctors: 3,
        maxDevices: 1,
      },
      "ACT-KEY-12345678",
    );
    expect(created.status).toBe("PENDING");

    // First activation sets activatedAt & expiresAt
    const day1 = new Date("2026-12-26T10:00:00.000Z");
    const env1 = service.activateLicense(
      {
        clinicCode: "CLN-NASHIK-01",
        activationKey: "ACT-KEY-12345678",
        deviceIdentifier: "dev-machine-001",
        deviceName: "Reception PC",
      },
      day1,
    );

    const localCheck = verifySignedLicense(env1, {
      publicKeyPem: keys.publicKeyPem,
      expectedClinicCode: "CLN-NASHIK-01",
      expectedDeviceIdentifier: "dev-machine-001",
      nowUtc: day1,
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(localCheck.valid).toBe(true);
    expect(localCheck.allowWrite).toBe(true);

    // Repeat activation 10 days later MUST NOT reset activatedAt or expiresAt
    const day10 = new Date("2027-01-05T10:00:00.000Z");
    const env2 = service.activateLicense(
      {
        clinicCode: "CLN-NASHIK-01",
        activationKey: "ACT-KEY-12345678",
        deviceIdentifier: "dev-machine-001",
        deviceName: "Reception PC",
      },
      day10,
    );
    expect(env2.payload.activatedAt).toBe(env1.payload.activatedAt);
    expect(env2.payload.expiresAt).toBe(env1.payload.expiresAt);

    // Enforces device limit of 1
    expect(() =>
      service.activateLicense(
        {
          clinicCode: "CLN-NASHIK-01",
          activationKey: "ACT-KEY-12345678",
          deviceIdentifier: "dev-machine-002",
          deviceName: "Unauthorized PC",
        },
        day10,
      ),
    ).toThrow(/Maximum registered devices/);

    // Device replacement allows new device and blocks old device
    service.replaceDevice(admin, {
      licenseId: created.licenseId,
      oldDeviceIdentifier: "dev-machine-001",
      newDeviceIdentifier: "dev-machine-002",
      newDeviceName: "Replacement Reception PC",
      reason: "Motherboard failure",
    });

    const replacedEnv = service.verifyLicense(
      {
        licenseId: created.licenseId,
        clinicCode: "CLN-NASHIK-01",
        deviceIdentifier: "dev-machine-002",
      },
      day10,
    );
    expect(replacedEnv.payload.deviceIdentifier).toBe("dev-machine-002");
    expect(() =>
      service.verifyLicense(
        {
          licenseId: created.licenseId,
          clinicCode: "CLN-NASHIK-01",
          deviceIdentifier: "dev-machine-001",
        },
        day10,
      ),
    ).toThrow(/not active/);

    // Suspension & revocation propagate to local verifier
    service.suspendLicense(admin, created.licenseId, "Billing hold");
    const suspendedEnv = service.verifyLicense(
      {
        licenseId: created.licenseId,
        clinicCode: "CLN-NASHIK-01",
        deviceIdentifier: "dev-machine-002",
      },
      day10,
    );
    const localSuspended = verifySignedLicense(suspendedEnv, {
      publicKeyPem: keys.publicKeyPem,
      expectedClinicCode: "CLN-NASHIK-01",
      expectedDeviceIdentifier: "dev-machine-002",
      nowUtc: day10,
      offlineGraceDays: 7,
      expiryMode: "read_only",
    });
    expect(localSuspended.status).toBe("SUSPENDED");
    expect(localSuspended.allowRead).toBe(true);
    expect(localSuspended.allowWrite).toBe(false);

    expect(service.getAuditLog(admin).length).toBeGreaterThanOrEqual(5);
  });

  it("strictly rejects any unapproved patient or clinical data fields in registration payloads", () => {
    const keys = generateLicensingKeyPair();
    const service = new CloudLicensingService(keys.privateKeyPem);

    expect(() =>
      service.submitApplication({
        clinicCode: "CLN-BAD-01",
        clinicName: "Bad Payload Clinic",
        city: "Nashik",
        state: "Maharashtra",
        country: "India",
        contactEmail: "bad@example.com",
        patientName: "Should Be Rejected",
      }),
    ).toThrow();
  });
});
