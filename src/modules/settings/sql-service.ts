import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { isValidBigIntId } from "@/modules/patients/schemas";

export const SETTINGS_SECTIONS = ["clinic", "opd", "inventory", "billing"] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export interface ClinicSettingsRecord {
  clinicName: string;
  doctorName: string;
  doctorQualifications: string;
  registrationNo: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
  openingHours: string;
  workingDays: string;
  timezone: string;
  currency: "INR";
  dateFormat: string;
  timeFormat: "12h" | "24h";
  defaultLanguage: "en" | "hi" | "mr";
  tokenPrefix: string;
  dailyTokenResetEnabled: boolean;
  allowWalkIns: boolean;
  defaultConsultationFeePaise: number;
  followUpFeePaise: number;
  followUpValidityDays: number;
  prescriptionFooter: string;
  receiptFooter: string;
  defaultLowStockThreshold: number;
  expiryAlertDays: number;
  defaultMedicineUnit: string;
  discountEnabled: boolean;
  maxDiscountPercent: number;
  taxEnabled: boolean;
  defaultTaxPercent: number;
  extendedSchemaAvailable: boolean;
}

export const DEFAULT_CLINIC_SETTINGS: ClinicSettingsRecord = {
  clinicName: "Clinic Desk OPD",
  doctorName: "Doctor",
  doctorQualifications: "",
  registrationNo: "",
  address: "",
  phone: "",
  email: "",
  logoUrl: "",
  openingHours: "09:00 AM - 08:00 PM",
  workingDays: "Mon - Sat",
  timezone: "Asia/Kolkata",
  currency: "INR",
  dateFormat: "DD/MM/YYYY",
  timeFormat: "12h",
  defaultLanguage: "en",
  tokenPrefix: "",
  dailyTokenResetEnabled: true,
  allowWalkIns: true,
  defaultConsultationFeePaise: 50000,
  followUpFeePaise: 25000,
  followUpValidityDays: 7,
  prescriptionFooter: "",
  receiptFooter: "Thank you for visiting. Get well soon.",
  defaultLowStockThreshold: 10,
  expiryAlertDays: 30,
  defaultMedicineUnit: "Tablet",
  discountEnabled: true,
  maxDiscountPercent: 20,
  taxEnabled: false,
  defaultTaxPercent: 0,
  extendedSchemaAvailable: false,
};

export const clinicSectionSchema = z.object({
  clinicName: z.string().trim().min(2).max(160),
  doctorName: z.string().trim().min(2).max(120),
  doctorQualifications: z.string().trim().max(200).default(""),
  registrationNo: z.string().trim().max(80).default(""),
  address: z.string().trim().max(500).default(""),
  phone: z.string().trim().max(32).default(""),
  email: z.string().trim().email("Enter a valid email address.").or(z.literal("")).default(""),
  logoUrl: z.string().trim().max(500).default(""),
  openingHours: z.string().trim().max(160).default("09:00 AM - 08:00 PM"),
  workingDays: z.string().trim().max(160).default("Mon - Sat"),
  dateFormat: z.enum(["DD/MM/YYYY", "YYYY-MM-DD", "MM/DD/YYYY"]).default("DD/MM/YYYY"),
  timeFormat: z.enum(["12h", "24h"]).default("12h"),
  defaultLanguage: z.enum(["en", "hi", "mr"]).default("en"),
  prescriptionFooter: z.string().trim().max(500).default(""),
});

export const opdSectionSchema = z.object({
  tokenPrefix: z.string().trim().max(16).default(""),
  dailyTokenResetEnabled: z.boolean().default(true),
  allowWalkIns: z.boolean().default(true),
  defaultConsultationFeePaise: z.coerce.number().int().min(0).max(10_000_000),
  followUpFeePaise: z.coerce.number().int().min(0).max(10_000_000),
  followUpValidityDays: z.coerce.number().int().min(0).max(365),
});

export const inventorySectionSchema = z.object({
  defaultLowStockThreshold: z.coerce.number().int().min(0).max(100_000),
  expiryAlertDays: z.coerce.number().int().min(1).max(365),
  defaultMedicineUnit: z.string().trim().min(1).max(40),
});

export const billingSectionSchema = z.object({
  receiptFooter: z.string().trim().max(500).default(""),
  discountEnabled: z.boolean().default(true),
  maxDiscountPercent: z.coerce.number().min(0).max(100),
  taxEnabled: z.boolean().default(false),
  defaultTaxPercent: z.coerce.number().min(0).max(50),
});

export function validateSettingsSection(section: SettingsSection, rawInput: unknown) {
  switch (section) {
    case "clinic":
      return clinicSectionSchema.parse(rawInput);
    case "opd":
      return opdSectionSchema.parse(rawInput);
    case "inventory":
      return inventorySectionSchema.parse(rawInput);
    case "billing":
      return billingSectionSchema.parse(rawInput);
  }
}

async function hasExtendedSettingsColumns(pool: sql.ConnectionPool): Promise<boolean> {
  const res = await pool.request().query<{ ColLen: number | null }>(
    "SELECT COL_LENGTH('dbo.ClinicSettings', 'DefaultConsultationFeePaise') AS ColLen;",
  );
  return res.recordset[0]?.ColLen !== null && res.recordset[0]?.ColLen !== undefined;
}

export async function getClinicSettings(): Promise<ClinicSettingsRecord> {
  const pool = await connectSQLServer();
  const extended = await hasExtendedSettingsColumns(pool);

  if (!extended) {
    const res = await pool.request().query<{
      ClinicName: string;
      DoctorName: string;
      RegistrationNo: string | null;
      Address: string | null;
      Phone: string | null;
      Email: string | null;
      Timezone: string;
    }>(`
      SELECT TOP (1) ClinicName, DoctorName, RegistrationNo, Address, Phone, Email, Timezone
      FROM dbo.ClinicSettings
      WHERE ClinicKey = 'primary';
    `);
    const row = res.recordset[0];
    if (!row) return { ...DEFAULT_CLINIC_SETTINGS, extendedSchemaAvailable: false };
    return {
      ...DEFAULT_CLINIC_SETTINGS,
      clinicName: row.ClinicName,
      doctorName: row.DoctorName,
      registrationNo: row.RegistrationNo ?? "",
      address: row.Address ?? "",
      phone: row.Phone ?? "",
      email: row.Email ?? "",
      timezone: row.Timezone ?? "Asia/Kolkata",
      extendedSchemaAvailable: false,
    };
  }

  const res = await pool.request().query<Record<string, unknown>>(`
    SELECT TOP (1) *
    FROM dbo.ClinicSettings
    WHERE ClinicKey = 'primary';
  `);
  const row = res.recordset[0];
  if (!row) return { ...DEFAULT_CLINIC_SETTINGS, extendedSchemaAvailable: true };

  return {
    clinicName: String(row.ClinicName ?? DEFAULT_CLINIC_SETTINGS.clinicName),
    doctorName: String(row.DoctorName ?? DEFAULT_CLINIC_SETTINGS.doctorName),
    doctorQualifications: String(row.DoctorQualifications ?? ""),
    registrationNo: String(row.RegistrationNo ?? ""),
    address: String(row.Address ?? ""),
    phone: String(row.Phone ?? ""),
    email: String(row.Email ?? ""),
    logoUrl: String(row.LogoUrl ?? ""),
    openingHours: String(row.OpeningHours ?? DEFAULT_CLINIC_SETTINGS.openingHours),
    workingDays: String(row.WorkingDays ?? DEFAULT_CLINIC_SETTINGS.workingDays),
    timezone: String(row.Timezone ?? "Asia/Kolkata"),
    currency: "INR",
    dateFormat: String(row.DateFormat ?? "DD/MM/YYYY"),
    timeFormat: row.TimeFormat === "24h" ? "24h" : "12h",
    defaultLanguage:
      row.DefaultLanguage === "hi" || row.DefaultLanguage === "mr" ? row.DefaultLanguage : "en",
    tokenPrefix: String(row.TokenPrefix ?? ""),
    dailyTokenResetEnabled: Boolean(row.DailyTokenResetEnabled ?? true),
    allowWalkIns: Boolean(row.AllowWalkIns ?? true),
    defaultConsultationFeePaise: Number(row.DefaultConsultationFeePaise ?? 50000),
    followUpFeePaise: Number(row.FollowUpFeePaise ?? 25000),
    followUpValidityDays: Number(row.FollowUpValidityDays ?? 7),
    prescriptionFooter: String(row.PrescriptionFooter ?? ""),
    receiptFooter: String(row.ReceiptFooter ?? DEFAULT_CLINIC_SETTINGS.receiptFooter),
    defaultLowStockThreshold: Number(row.DefaultLowStockThreshold ?? 10),
    expiryAlertDays: Number(row.ExpiryAlertDays ?? 30),
    defaultMedicineUnit: String(row.DefaultMedicineUnit ?? "Tablet"),
    discountEnabled: Boolean(row.DiscountEnabled ?? true),
    maxDiscountPercent: Number(row.MaxDiscountPercent ?? 20),
    taxEnabled: Boolean(row.TaxEnabled ?? false),
    defaultTaxPercent: Number(row.DefaultTaxPercent ?? 0),
    extendedSchemaAvailable: true,
  };
}

export async function updateClinicSettings(
  section: SettingsSection,
  rawInput: unknown,
  actorUserId: string,
): Promise<ClinicSettingsRecord> {
  const pool = await connectSQLServer();
  const extended = await hasExtendedSettingsColumns(pool);
  if (!extended) {
    throw new AppError(
      "Extended clinic settings schema is not installed yet. Run database/migrations/012_clinic_settings_and_preferences.sql after backup.",
      "SETTINGS_SCHEMA_MISSING",
      503,
    );
  }

  const parsed = validateSettingsSection(section, rawInput);
  const actorId = isValidBigIntId(actorUserId) ? actorUserId : null;
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

  try {
    const req = new sql.Request(tx).input("actorId", sql.BigInt, actorId);

    if (section === "clinic") {
      const c = parsed as z.infer<typeof clinicSectionSchema>;
      await req
        .input("clinicName", sql.NVarChar(160), c.clinicName)
        .input("doctorName", sql.NVarChar(120), c.doctorName)
        .input("doctorQualifications", sql.NVarChar(200), c.doctorQualifications || null)
        .input("registrationNo", sql.NVarChar(80), c.registrationNo || null)
        .input("address", sql.NVarChar(500), c.address || null)
        .input("phone", sql.NVarChar(32), c.phone || null)
        .input("email", sql.NVarChar(254), c.email || null)
        .input("logoUrl", sql.NVarChar(500), c.logoUrl || null)
        .input("openingHours", sql.NVarChar(160), c.openingHours || null)
        .input("workingDays", sql.NVarChar(160), c.workingDays || null)
        .input("dateFormat", sql.NVarChar(30), c.dateFormat)
        .input("timeFormat", sql.NVarChar(10), c.timeFormat)
        .input("defaultLanguage", sql.NVarChar(20), c.defaultLanguage)
        .input("prescriptionFooter", sql.NVarChar(500), c.prescriptionFooter || null)
        .query(`
          UPDATE dbo.ClinicSettings
          SET
            ClinicName = @clinicName,
            DoctorName = @doctorName,
            DoctorQualifications = @doctorQualifications,
            RegistrationNo = @registrationNo,
            Address = @address,
            Phone = @phone,
            Email = @email,
            LogoUrl = @logoUrl,
            OpeningHours = @openingHours,
            WorkingDays = @workingDays,
            DateFormat = @dateFormat,
            TimeFormat = @timeFormat,
            DefaultLanguage = @defaultLanguage,
            PrescriptionFooter = @prescriptionFooter,
            UpdatedByUserId = @actorId,
            UpdatedAt = SYSDATETIME()
          WHERE ClinicKey = 'primary';
        `);
    } else if (section === "opd") {
      const o = parsed as z.infer<typeof opdSectionSchema>;
      await req
        .input("tokenPrefix", sql.NVarChar(16), o.tokenPrefix)
        .input("dailyTokenResetEnabled", sql.Bit, o.dailyTokenResetEnabled ? 1 : 0)
        .input("allowWalkIns", sql.Bit, o.allowWalkIns ? 1 : 0)
        .input("defaultConsultationFeePaise", sql.BigInt, o.defaultConsultationFeePaise)
        .input("followUpFeePaise", sql.BigInt, o.followUpFeePaise)
        .input("followUpValidityDays", sql.Int, o.followUpValidityDays)
        .query(`
          UPDATE dbo.ClinicSettings
          SET
            TokenPrefix = @tokenPrefix,
            DailyTokenResetEnabled = @dailyTokenResetEnabled,
            AllowWalkIns = @allowWalkIns,
            DefaultConsultationFeePaise = @defaultConsultationFeePaise,
            FollowUpFeePaise = @followUpFeePaise,
            FollowUpValidityDays = @followUpValidityDays,
            UpdatedByUserId = @actorId,
            UpdatedAt = SYSDATETIME()
          WHERE ClinicKey = 'primary';
        `);
    } else if (section === "inventory") {
      const inv = parsed as z.infer<typeof inventorySectionSchema>;
      await req
        .input("defaultLowStockThreshold", sql.Int, inv.defaultLowStockThreshold)
        .input("expiryAlertDays", sql.Int, inv.expiryAlertDays)
        .input("defaultMedicineUnit", sql.NVarChar(40), inv.defaultMedicineUnit)
        .query(`
          UPDATE dbo.ClinicSettings
          SET
            DefaultLowStockThreshold = @defaultLowStockThreshold,
            ExpiryAlertDays = @expiryAlertDays,
            DefaultMedicineUnit = @defaultMedicineUnit,
            UpdatedByUserId = @actorId,
            UpdatedAt = SYSDATETIME()
          WHERE ClinicKey = 'primary';
        `);
    } else if (section === "billing") {
      const b = parsed as z.infer<typeof billingSectionSchema>;
      await req
        .input("receiptFooter", sql.NVarChar(500), b.receiptFooter || null)
        .input("discountEnabled", sql.Bit, b.discountEnabled ? 1 : 0)
        .input("maxDiscountPercent", sql.Decimal(5, 2), b.maxDiscountPercent)
        .input("taxEnabled", sql.Bit, b.taxEnabled ? 1 : 0)
        .input("defaultTaxPercent", sql.Decimal(5, 2), b.defaultTaxPercent)
        .query(`
          UPDATE dbo.ClinicSettings
          SET
            ReceiptFooter = @receiptFooter,
            DiscountEnabled = @discountEnabled,
            MaxDiscountPercent = @maxDiscountPercent,
            TaxEnabled = @taxEnabled,
            DefaultTaxPercent = @defaultTaxPercent,
            UpdatedByUserId = @actorId,
            UpdatedAt = SYSDATETIME()
          WHERE ClinicKey = 'primary';
        `);
    }

    await new sql.Request(tx)
      .input("actorId", sql.BigInt, actorId)
      .input("section", sql.NVarChar(40), section)
      .input("changesJson", sql.NVarChar(sql.MAX), JSON.stringify(parsed))
      .query(`
        INSERT INTO dbo.ClinicSettingsAuditLogs (ActorUserId, Section, ChangesJson)
        VALUES (@actorId, @section, @changesJson);
      `);

    await tx.commit();
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw error;
  }

  return getClinicSettings();
}

export async function listClinicUsersWithRoles() {
  const pool = await connectSQLServer();
  const usersRes = await pool.request().query<{
    UserId: string;
    Name: string;
    Email: string;
    Active: boolean;
    IsPrimaryDoctor: boolean;
  }>(`
    SELECT
      CONVERT(NVARCHAR(32), UserId) AS UserId,
      Name,
      Email,
      Active,
      IsPrimaryDoctor
    FROM dbo.Users
    ORDER BY Name ASC;
  `);

  const roleMap = new Map<string, string[]>();
  try {
    const rolesRes = await pool.request().query<{ UserId: string; RoleCode: string }>(`
      SELECT CONVERT(NVARCHAR(32), ur.UserId) AS UserId, r.RoleCode
      FROM dbo.UserRoles ur
      INNER JOIN dbo.Roles r ON r.RoleId = ur.RoleId
      WHERE r.IsActive = 1;
    `);
    for (const row of rolesRes.recordset) {
      const list = roleMap.get(String(row.UserId)) ?? [];
      list.push(row.RoleCode);
      roleMap.set(String(row.UserId), list);
    }
  } catch (err: unknown) {
    if ((err as { number?: number })?.number !== 208) throw err;
  }

  return usersRes.recordset.map((u) => ({
    id: String(u.UserId),
    name: u.Name,
    email: u.Email,
    active: Boolean(u.Active),
    isPrimaryDoctor: Boolean(u.IsPrimaryDoctor),
    roles: roleMap.get(String(u.UserId)) ?? (u.IsPrimaryDoctor ? ["DOCTOR"] : []),
  }));
}

export async function setUserActiveStatus(
  targetUserId: string,
  active: boolean,
  actorUserId: string,
) {
  if (!isValidBigIntId(targetUserId)) {
    throw new AppError("Invalid user identifier.", "INVALID_USER_ID", 400);
  }
  if (targetUserId === actorUserId && !active) {
    throw new AppError("You cannot deactivate your own account.", "SELF_DEACTIVATION_FORBIDDEN", 403);
  }

  const pool = await connectSQLServer();
  const res = await pool
    .request()
    .input("userId", sql.BigInt, targetUserId)
    .input("active", sql.Bit, active ? 1 : 0)
    .query<{ UserId: string }>(`
      UPDATE dbo.Users
      SET Active = @active, UpdatedAt = SYSDATETIME()
      OUTPUT CONVERT(NVARCHAR(32), INSERTED.UserId) AS UserId
      WHERE UserId = @userId;
    `);

  if (res.recordset.length === 0) {
    throw new AppError("User not found.", "USER_NOT_FOUND", 404);
  }

  return { id: targetUserId, active };
}
