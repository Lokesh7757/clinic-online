import { z } from "zod";

export const clinicApplicationStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export type ClinicApplicationStatus = z.infer<typeof clinicApplicationStatusSchema>;

export const licenseStatusSchema = z.enum(["PENDING", "ACTIVE", "EXPIRED", "SUSPENDED", "REVOKED"]);
export type CloudLicenseStatus = z.infer<typeof licenseStatusSchema>;

export const deviceStatusSchema = z.enum(["ACTIVE", "DEACTIVATED", "REPLACED"]);
export type DeviceStatus = z.infer<typeof deviceStatusSchema>;

/** Strict schemas reject any unapproved patient or clinical data fields. */
export const submitClinicApplicationSchema = z
  .object({
    clinicCode: z.string().min(3).max(40).regex(/^[A-Z0-9\-]+$/),
    clinicName: z.string().min(2).max(160),
    city: z.string().min(2).max(80),
    state: z.string().min(2).max(80),
    country: z.string().min(2).max(80).default("India"),
    contactEmail: z.string().email(),
  })
  .strict();

export const createLicenseSchema = z
  .object({
    clinicCode: z.string().min(3).max(40),
    durationDays: z.number().int().min(1).max(3650),
    maxDoctors: z.number().int().min(1).max(500),
    maxDevices: z.number().int().min(1).max(50).default(1),
  })
  .strict();

export const activateLicenseSchema = z
  .object({
    clinicCode: z.string().min(3).max(40),
    activationKey: z.string().min(8).max(128),
    deviceIdentifier: z.string().min(6).max(128),
    deviceName: z.string().min(2).max(120),
  })
  .strict();

export const replaceDeviceSchema = z
  .object({
    licenseId: z.string().min(4),
    oldDeviceIdentifier: z.string().min(6).max(128),
    newDeviceIdentifier: z.string().min(6).max(128),
    newDeviceName: z.string().min(2).max(120),
    reason: z.string().min(4).max(300),
  })
  .strict();

export const verifyCloudLicenseSchema = z
  .object({
    licenseId: z.string().min(4),
    clinicCode: z.string().min(3).max(40),
    deviceIdentifier: z.string().min(6).max(128),
  })
  .strict();

export interface ClinicApplicationRecord {
  applicationId: string;
  clinicCode: string;
  clinicName: string;
  city: string;
  state: string;
  country: string;
  contactEmail: string;
  status: ClinicApplicationStatus;
  submittedAtUtc: string;
  reviewedAtUtc?: string;
  reviewedByAdminId?: string;
  rejectionReason?: string;
}

export interface CloudDeviceRecord {
  deviceIdentifier: string;
  deviceName: string;
  status: DeviceStatus;
  registeredAtUtc: string;
  replacedByDeviceId?: string;
  reason?: string;
}

export interface CloudLicenseRecord {
  licenseId: string;
  clinicCode: string;
  status: CloudLicenseStatus;
  durationDays: number;
  maxDoctors: number;
  maxDevices: number;
  activationKeyHash: string;
  createdAtUtc: string;
  activatedAtUtc?: string;
  expiresAtUtc?: string;
  lastIssuedAtUtc?: string;
  suspensionReason?: string;
  revocationReason?: string;
  devices: CloudDeviceRecord[];
}

export interface CloudLicensingAuditEvent {
  eventId: string;
  timestampUtc: string;
  actorId: string;
  action: string;
  entityId: string;
  details: string;
}
