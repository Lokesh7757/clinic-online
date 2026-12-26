import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/errors";
import { safeEqualHex, sha256Hex } from "@/lib/security/crypto";
import type { SignedLicenseEnvelope } from "@/modules/licensing/license-verifier";
import {
  activateLicenseSchema,
  createLicenseSchema,
  replaceDeviceSchema,
  submitClinicApplicationSchema,
  verifyCloudLicenseSchema,
  type ClinicApplicationRecord,
  type CloudLicenseRecord,
  type CloudLicensingAuditEvent,
} from "@/modules/licensing-service/schemas";
import { signLicensePayload } from "@/modules/licensing-service/signing";

export type LicensingAdminRole = "LICENSING_ADMIN";

export interface LicensingAdminActor {
  adminId: string;
  role: LicensingAdminRole;
}

/**
 * Isolated Cloud Licensing Service domain implementation.
 * Completely independent from local SQL Server patient/clinical databases.
 * Never receives or stores patient records, prescriptions, notes, attachments, or invoices.
 */
export class CloudLicensingService {
  private readonly applications = new Map<string, ClinicApplicationRecord>();
  private readonly licenses = new Map<string, CloudLicenseRecord>();
  private readonly auditLog: CloudLicensingAuditEvent[] = [];

  constructor(private readonly privateKeyPem: string) {}

  private requireAdmin(actor: LicensingAdminActor): void {
    if (actor.role !== "LICENSING_ADMIN") {
      throw new AppError("Licensing administrator privileges required.", "FORBIDDEN", 403);
    }
  }

  private recordAudit(actorId: string, action: string, entityId: string, details: string): void {
    this.auditLog.push({
      eventId: `aud_${randomUUID()}`,
      timestampUtc: new Date().toISOString(),
      actorId,
      action,
      entityId,
      details,
    });
  }

  submitApplication(raw: unknown): ClinicApplicationRecord {
    const input = submitClinicApplicationSchema.parse(raw);
    const applicationId = `app_${randomUUID().slice(0, 8)}`;
    const record: ClinicApplicationRecord = {
      applicationId,
      ...input,
      status: "PENDING",
      submittedAtUtc: new Date().toISOString(),
    };
    this.applications.set(applicationId, record);
    this.recordAudit("public", "APPLICATION_SUBMITTED", applicationId, `Clinic ${input.clinicCode} applied.`);
    return record;
  }

  reviewApplication(
    actor: LicensingAdminActor,
    applicationId: string,
    decision: "APPROVED" | "REJECTED",
    rejectionReason?: string,
  ): ClinicApplicationRecord {
    this.requireAdmin(actor);
    const app = this.applications.get(applicationId);
    if (!app) throw new AppError("Clinic application not found.", "NOT_FOUND", 404);
    app.status = decision;
    app.reviewedAtUtc = new Date().toISOString();
    app.reviewedByAdminId = actor.adminId;
    if (decision === "REJECTED") {
      app.rejectionReason = rejectionReason ?? "Application rejected by administrator.";
    }
    this.recordAudit(actor.adminId, `APPLICATION_${decision}`, applicationId, `Decision: ${decision}`);
    return app;
  }

  createLicense(
    actor: LicensingAdminActor,
    raw: unknown,
    plainActivationKey: string,
  ): Omit<CloudLicenseRecord, "activationKeyHash"> {
    this.requireAdmin(actor);
    const input = createLicenseSchema.parse(raw);
    if (plainActivationKey.length < 8) {
      throw new AppError("Activation key must be at least 8 characters.", "WEAK_ACTIVATION_KEY", 400);
    }

    const licenseId = `LIC-${randomUUID().slice(0, 8).toUpperCase()}`;
    const record: CloudLicenseRecord = {
      licenseId,
      clinicCode: input.clinicCode,
      status: "PENDING",
      durationDays: input.durationDays,
      maxDoctors: input.maxDoctors,
      maxDevices: input.maxDevices,
      activationKeyHash: sha256Hex(plainActivationKey),
      createdAtUtc: new Date().toISOString(),
      devices: [],
    };
    this.licenses.set(licenseId, record);
    this.recordAudit(actor.adminId, "LICENSE_CREATED", licenseId, `Clinic ${input.clinicCode}, ${input.durationDays} days.`);
    const { activationKeyHash: _omit, ...publicView } = record;
    void _omit;
    return publicView;
  }

  activateLicense(raw: unknown, nowUtc = new Date()): SignedLicenseEnvelope {
    const input = activateLicenseSchema.parse(raw);
    const candidate = [...this.licenses.values()].find((l) => l.clinicCode === input.clinicCode);
    if (!candidate) {
      throw new AppError("No license found for clinic code.", "LICENSE_NOT_FOUND", 404);
    }

    if (!safeEqualHex(candidate.activationKeyHash, sha256Hex(input.activationKey))) {
      throw new AppError("Invalid activation key.", "INVALID_ACTIVATION_KEY", 401);
    }

    if (candidate.status === "REVOKED" || candidate.status === "SUSPENDED") {
      throw new AppError(`License is ${candidate.status} and cannot be activated.`, "LICENSE_NOT_ACTIVATABLE", 403);
    }

    const existingDevice = candidate.devices.find((d) => d.deviceIdentifier === input.deviceIdentifier);
    if (!existingDevice) {
      const activeCount = candidate.devices.filter((d) => d.status === "ACTIVE").length;
      if (activeCount >= candidate.maxDevices) {
        throw new AppError("Maximum registered devices limit reached.", "DEVICE_LIMIT_REACHED", 403);
      }
      candidate.devices.push({
        deviceIdentifier: input.deviceIdentifier,
        deviceName: input.deviceName,
        status: "ACTIVE",
        registeredAtUtc: nowUtc.toISOString(),
      });
    } else if (existingDevice.status !== "ACTIVE") {
      throw new AppError("This device has been deactivated or replaced.", "DEVICE_INACTIVE", 403);
    }

    // CRITICAL: First activation establishes activatedAt/expiresAt. Repeat activations NEVER reset dates.
    if (!candidate.activatedAtUtc) {
      candidate.activatedAtUtc = nowUtc.toISOString();
      candidate.expiresAtUtc = new Date(
        nowUtc.getTime() + candidate.durationDays * 24 * 60 * 60 * 1000,
      ).toISOString();
      candidate.status = "ACTIVE";
    }

    candidate.lastIssuedAtUtc = nowUtc.toISOString();
    this.recordAudit(input.clinicCode, "LICENSE_ACTIVATED", candidate.licenseId, `Device ${input.deviceIdentifier}`);
    return this.buildSignedEnvelope(candidate, input.deviceIdentifier, nowUtc);
  }

  verifyLicense(raw: unknown, nowUtc = new Date()): SignedLicenseEnvelope {
    const input = verifyCloudLicenseSchema.parse(raw);
    const license = this.licenses.get(input.licenseId);
    if (!license || license.clinicCode !== input.clinicCode) {
      throw new AppError("License not found.", "LICENSE_NOT_FOUND", 404);
    }

    const device = license.devices.find(
      (d) => d.deviceIdentifier === input.deviceIdentifier && d.status === "ACTIVE",
    );
    if (!device) {
      throw new AppError("Device is not active on this license.", "DEVICE_MISMATCH", 403);
    }

    if (
      license.status === "ACTIVE" &&
      license.expiresAtUtc &&
      nowUtc.getTime() > new Date(license.expiresAtUtc).getTime()
    ) {
      license.status = "EXPIRED";
    }

    license.lastIssuedAtUtc = nowUtc.toISOString();
    return this.buildSignedEnvelope(license, input.deviceIdentifier, nowUtc);
  }

  renewLicense(actor: LicensingAdminActor, licenseId: string, additionalDays: number, nowUtc = new Date()): CloudLicenseRecord {
    this.requireAdmin(actor);
    const license = this.licenses.get(licenseId);
    if (!license) throw new AppError("License not found.", "LICENSE_NOT_FOUND", 404);
    if (license.status === "REVOKED") {
      throw new AppError("Revoked licenses cannot be renewed.", "LICENSE_REVOKED", 400);
    }
    const baseMs = Math.max(
      nowUtc.getTime(),
      license.expiresAtUtc ? new Date(license.expiresAtUtc).getTime() : nowUtc.getTime(),
    );
    license.expiresAtUtc = new Date(baseMs + additionalDays * 24 * 60 * 60 * 1000).toISOString();
    license.status = "ACTIVE";
    this.recordAudit(actor.adminId, "LICENSE_RENEWED", licenseId, `Extended by ${additionalDays} days.`);
    return license;
  }

  suspendLicense(actor: LicensingAdminActor, licenseId: string, reason: string): CloudLicenseRecord {
    this.requireAdmin(actor);
    const license = this.licenses.get(licenseId);
    if (!license) throw new AppError("License not found.", "LICENSE_NOT_FOUND", 404);
    license.status = "SUSPENDED";
    license.suspensionReason = reason;
    this.recordAudit(actor.adminId, "LICENSE_SUSPENDED", licenseId, reason);
    return license;
  }

  revokeLicense(actor: LicensingAdminActor, licenseId: string, reason: string): CloudLicenseRecord {
    this.requireAdmin(actor);
    const license = this.licenses.get(licenseId);
    if (!license) throw new AppError("License not found.", "LICENSE_NOT_FOUND", 404);
    license.status = "REVOKED";
    license.revocationReason = reason;
    this.recordAudit(actor.adminId, "LICENSE_REVOKED", licenseId, reason);
    return license;
  }

  replaceDevice(actor: LicensingAdminActor, raw: unknown, nowUtc = new Date()): CloudLicenseRecord {
    this.requireAdmin(actor);
    const input = replaceDeviceSchema.parse(raw);
    const license = this.licenses.get(input.licenseId);
    if (!license) throw new AppError("License not found.", "LICENSE_NOT_FOUND", 404);
    const oldDev = license.devices.find(
      (d) => d.deviceIdentifier === input.oldDeviceIdentifier && d.status === "ACTIVE",
    );
    if (!oldDev) {
      throw new AppError("Active device to replace was not found.", "DEVICE_NOT_FOUND", 404);
    }
    oldDev.status = "REPLACED";
    oldDev.replacedByDeviceId = input.newDeviceIdentifier;
    oldDev.reason = input.reason;
    license.devices.push({
      deviceIdentifier: input.newDeviceIdentifier,
      deviceName: input.newDeviceName,
      status: "ACTIVE",
      registeredAtUtc: nowUtc.toISOString(),
    });
    this.recordAudit(
      actor.adminId,
      "DEVICE_REPLACED",
      license.licenseId,
      `${input.oldDeviceIdentifier} -> ${input.newDeviceIdentifier}`,
    );
    return license;
  }

  getAuditLog(actor: LicensingAdminActor): CloudLicensingAuditEvent[] {
    this.requireAdmin(actor);
    return [...this.auditLog];
  }

  private buildSignedEnvelope(
    license: CloudLicenseRecord,
    deviceIdentifier: string,
    nowUtc: Date,
  ): SignedLicenseEnvelope {
    return signLicensePayload(
      {
        licenseId: license.licenseId,
        clinicCode: license.clinicCode,
        deviceIdentifier,
        status: license.status,
        activatedAt: license.activatedAtUtc ?? nowUtc.toISOString(),
        expiresAt: license.expiresAtUtc ?? nowUtc.toISOString(),
        issuedAt: nowUtc.toISOString(),
        maxDoctors: license.maxDoctors,
      },
      this.privateKeyPem,
    );
  }
}
