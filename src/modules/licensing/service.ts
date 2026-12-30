import crypto from "node:crypto";
import { compare, hash } from "bcryptjs";
import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectLicensingSQLServer } from "@/lib/licensing-sqlserver";
import {
  generateActivationKey,
  hashActivationKey,
  signLicenseEntitlement,
  type SignedLicenseEnvelope,
} from "./crypto";

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export const adminLoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200),
});

export const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(100),
  durationDays: z.coerce.number().int().min(1).max(3650),
  pricePaise: z.coerce.number().int().min(0).max(1_000_000_000),
  description: z.string().trim().max(500).optional().nullable(),
  maxDevices: z.coerce.number().int().min(1).max(100).default(1),
  includedModules: z
    .array(z.string().trim().min(1).max(40))
    .min(1)
    .default(["patients", "opd", "consultation", "prescriptions", "inventory", "billing", "reports"]),
});

export const createClinicSchema = z
  .object({
    clinicName: z.string().trim().min(2, "Clinic name is required.").max(160),
    doctorName: z.string().trim().min(2, "Doctor name is required.").max(120),
    registeredEmail: z.string().trim().email("Enter a valid email address.").max(254),
    doctorPassword: z
      .string()
      .min(8, "Initial doctor password must be at least 8 characters.")
      .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "Password is too long."),
    phone: z.string().trim().max(32).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    city: z.string().trim().max(100).optional().nullable(),
    state: z.string().trim().max(100).optional().nullable(),
    pinCode: z.string().trim().max(20).optional().nullable(),
    planId: z.string().regex(/^\d{1,19}$/, "Select a valid subscription plan."),
    startDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    endDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    maxDevices: z.coerce.number().int().min(1).max(100).default(1),
  })
  .refine(
    (data) => new Date(data.endDate).getTime() > new Date(data.startDate).getTime(),
    { message: "Subscription end date must be after start date.", path: ["endDate"] },
  );

export const renewSubscriptionSchema = z
  .object({
    planId: z.string().regex(/^\d{1,19}$/, "Select a valid subscription plan."),
    startDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    endDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    maxDevices: z.coerce.number().int().min(1).max(100).optional(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (data) => new Date(data.endDate).getTime() > new Date(data.startDate).getTime(),
    { message: "Renewal end date must be after start date.", path: ["endDate"] },
  );

export const suspendClinicSchema = z.object({
  reason: z.string().trim().min(3, "Suspension reason is required.").max(500),
});

export const activateLicenseSchema = z.object({
  activationKey: z.string().trim().min(10, "Enter a valid activation key.").max(64),
  email: z.string().trim().email("Enter the registered email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
  deviceId: z.string().trim().min(16).max(128),
  deviceLabel: z.string().trim().max(160).optional(),
  appVersion: z.string().trim().max(40).optional(),
});

export const verifyLicenseSchema = z.object({
  clinicId: z.string().regex(/^\d{1,19}$/),
  deviceId: z.string().trim().min(16).max(128),
  appVersion: z.string().trim().max(40).optional(),
});

function toUtcStart(dateStr: string): Date {
  return dateStr.length === 10 ? new Date(`${dateStr}T00:00:00.000Z`) : new Date(dateStr);
}

function toUtcEnd(dateStr: string): Date {
  return dateStr.length === 10 ? new Date(`${dateStr}T23:59:59.999Z`) : new Date(dateStr);
}

function getPrivateKeyPem(): string {
  const raw = process.env.LICENSING_ED25519_PRIVATE_KEY_PEM;
  if (!raw) {
    throw new AppError("Licensing signing key is not configured.", "SERVER_MISCONFIGURED", 500);
  }
  return raw.replace(/\\n/g, "\n");
}

function deriveSubscriptionStatus(start: Date, end: Date, dbStatus: string): string {
  if (dbStatus === "SUSPENDED" || dbStatus === "CANCELLED") return dbStatus;
  const now = Date.now();
  if (now < start.getTime()) return "SCHEDULED";
  if (now > end.getTime()) return "EXPIRED";
  return "ACTIVE";
}

function extractSqlError(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  if ("number" in error && typeof error.number === "number") return error.number;
  return null;
}

async function writeAdminAudit(
  txOrPool: InstanceType<typeof sql.Transaction> | InstanceType<typeof sql.ConnectionPool>,
  params: { adminUserId: string | null; action: string; entityType: string; entityId?: string | null; reference?: string | null },
): Promise<void> {
  const req =
    txOrPool instanceof sql.Transaction ? new sql.Request(txOrPool) : txOrPool.request();
  await req
    .input("adminUserId", sql.BigInt, params.adminUserId)
    .input("action", sql.NVarChar(60), params.action)
    .input("entityType", sql.NVarChar(60), params.entityType)
    .input("entityId", sql.BigInt, params.entityId ?? null)
    .input("reference", sql.NVarChar(160), params.reference ?? null)
    .query(`
      INSERT INTO dbo.AdminAuditLogs (AdminUserId, Action, EntityType, EntityId, Reference, CreatedAt)
      VALUES (@adminUserId, @action, @entityType, @entityId, @reference, SYSUTCDATETIME());
    `);
}

async function writeVerificationLog(
  pool: InstanceType<typeof sql.ConnectionPool>,
  params: { clinicId: string | null; deviceId: string | null; eventType: "ACTIVATE" | "VERIFY"; outcome: "SUCCESS" | "DENIED"; reasonCode?: string },
): Promise<void> {
  try {
    await pool
      .request()
      .input("clinicId", sql.BigInt, params.clinicId)
      .input("deviceId", sql.NVarChar(128), params.deviceId)
      .input("eventType", sql.NVarChar(30), params.eventType)
      .input("outcome", sql.NVarChar(20), params.outcome)
      .input("reasonCode", sql.NVarChar(60), params.reasonCode ?? null)
      .query(`
        INSERT INTO dbo.LicenseVerifications (ClinicId, DeviceId, EventType, Outcome, ReasonCode, VerifiedAt)
        VALUES (@clinicId, @deviceId, @eventType, @outcome, @reasonCode, SYSUTCDATETIME());
      `);
  } catch {
    // Do not mask primary license response if verification log write fails.
  }
}

export async function authenticateSuperAdmin(rawInput: unknown) {
  const input = adminLoginSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();
  const pool = await connectLicensingSQLServer();

  const res = await pool
    .request()
    .input("email", sql.NVarChar(254), email)
    .query<{
      AdminUserId: string;
      Name: string;
      Email: string;
      PasswordHash: string;
      Role: "SUPER_ADMIN" | "SUPPORT_ADMIN";
      Active: boolean;
      FailedLoginAttempts: number;
      LockedUntil: Date | string | null;
    }>(`
      SELECT TOP (1)
        CAST(AdminUserId AS VARCHAR(20)) AS AdminUserId,
        Name,
        Email,
        PasswordHash,
        Role,
        Active,
        FailedLoginAttempts,
        LockedUntil
      FROM dbo.AdminUsers
      WHERE Email = @email;
    `);

  const admin = res.recordset[0];
  if (!admin || !admin.Active) {
    throw new AppError("Invalid email or password.", "INVALID_CREDENTIALS", 401);
  }

  if (admin.LockedUntil && new Date(admin.LockedUntil).getTime() > Date.now()) {
    throw new AppError(
      "Account temporarily locked due to repeated failed attempts. Try again later.",
      "ACCOUNT_LOCKED",
      429,
    );
  }

  const valid = await compare(input.password, admin.PasswordHash);
  if (!valid) {
    const nextAttempts = admin.FailedLoginAttempts + 1;
    const lockUntil =
      nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000)
        : null;

    await pool
      .request()
      .input("adminId", sql.BigInt, admin.AdminUserId)
      .input("attempts", sql.Int, nextAttempts)
      .input("lockedUntil", sql.DateTime2, lockUntil)
      .query(`
        UPDATE dbo.AdminUsers
        SET FailedLoginAttempts = @attempts, LockedUntil = @lockedUntil, UpdatedAt = SYSUTCDATETIME()
        WHERE AdminUserId = @adminId;
      `);

    throw new AppError("Invalid email or password.", "INVALID_CREDENTIALS", 401);
  }

  await pool
    .request()
    .input("adminId", sql.BigInt, admin.AdminUserId)
    .query(`
      UPDATE dbo.AdminUsers
      SET FailedLoginAttempts = 0, LockedUntil = NULL, LastLoginAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
      WHERE AdminUserId = @adminId;
    `);

  await writeAdminAudit(pool, {
    adminUserId: admin.AdminUserId,
    action: "ADMIN_LOGIN",
    entityType: "AdminUser",
    entityId: admin.AdminUserId,
    reference: admin.Email,
  });

  return {
    adminId: admin.AdminUserId,
    name: admin.Name,
    email: admin.Email,
    role: admin.Role,
  };
}

export async function getAdminDashboardStats() {
  const pool = await connectLicensingSQLServer();
  const [countsRes, expiringRes, recentClinicsRes, recentAuditRes] = await Promise.all([
    pool.request().query<{
      TotalClinics: string;
      ActiveSubs: string;
      ScheduledSubs: string;
      ExpiringSubs: string;
      ExpiredSubs: string;
      SuspendedSubs: string;
      TotalKeys: string;
      ActiveDevices: string;
    }>(`
      SELECT
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.Clinics) AS TotalClinics,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.Subscriptions WHERE Status = 'ACTIVE' AND StartDate <= SYSUTCDATETIME() AND EndDate >= SYSUTCDATETIME()) AS ActiveSubs,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.Subscriptions WHERE Status IN ('ACTIVE','SCHEDULED') AND StartDate > SYSUTCDATETIME()) AS ScheduledSubs,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.Subscriptions WHERE Status = 'ACTIVE' AND EndDate >= SYSUTCDATETIME() AND EndDate <= DATEADD(DAY, 7, SYSUTCDATETIME())) AS ExpiringSubs,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.Subscriptions WHERE Status = 'EXPIRED' OR (Status = 'ACTIVE' AND EndDate < SYSUTCDATETIME())) AS ExpiredSubs,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.Subscriptions WHERE Status = 'SUSPENDED') AS SuspendedSubs,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.LicenseKeys) AS TotalKeys,
        (SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) FROM dbo.DeviceActivations WHERE Status = 'ACTIVE') AS ActiveDevices;
    `),
    pool.request().query(`
      SELECT TOP (10)
        CAST(c.ClinicId AS VARCHAR(20)) AS clinicId,
        c.ClinicCode AS clinicCode,
        c.ClinicName AS clinicName,
        c.RegisteredEmail AS registeredEmail,
        s.EndDate AS endDate,
        p.Name AS planName
      FROM dbo.Subscriptions s
      INNER JOIN dbo.Clinics c ON c.ClinicId = s.ClinicId
      INNER JOIN dbo.SubscriptionPlans p ON p.PlanId = s.PlanId
      WHERE s.Status = 'ACTIVE'
        AND s.EndDate >= SYSUTCDATETIME()
        AND s.EndDate <= DATEADD(DAY, 7, SYSUTCDATETIME())
      ORDER BY s.EndDate ASC;
    `),
    pool.request().query(`
      SELECT TOP (8)
        CAST(c.ClinicId AS VARCHAR(20)) AS clinicId,
        c.ClinicCode AS clinicCode,
        c.ClinicName AS clinicName,
        c.DoctorName AS doctorName,
        c.Status AS status,
        c.CreatedAt AS createdAt
      FROM dbo.Clinics c
      ORDER BY c.CreatedAt DESC;
    `),
    pool.request().query(`
      SELECT TOP (12)
        CAST(a.AdminAuditLogId AS VARCHAR(20)) AS id,
        a.Action AS action,
        a.EntityType AS entityType,
        a.Reference AS reference,
        a.CreatedAt AS createdAt
      FROM dbo.AdminAuditLogs a
      ORDER BY a.CreatedAt DESC;
    `),
  ]);

  const c = countsRes.recordset[0];
  return {
    totalClinics: Number(c?.TotalClinics ?? "0"),
    activeSubscriptions: Number(c?.ActiveSubs ?? "0"),
    scheduledSubscriptions: Number(c?.ScheduledSubs ?? "0"),
    expiringSubscriptions: Number(c?.ExpiringSubs ?? "0"),
    expiredSubscriptions: Number(c?.ExpiredSubs ?? "0"),
    suspendedSubscriptions: Number(c?.SuspendedSubs ?? "0"),
    totalKeys: Number(c?.TotalKeys ?? "0"),
    activeDevices: Number(c?.ActiveDevices ?? "0"),
    expiringSoon: expiringRes.recordset,
    recentClinics: recentClinicsRes.recordset,
    recentAuditLogs: recentAuditRes.recordset,
  };
}

export async function listSubscriptionPlans() {
  const pool = await connectLicensingSQLServer();
  const res = await pool.request().query(`
    SELECT
      CAST(PlanId AS VARCHAR(20)) AS id,
      Name AS name,
      DurationDays AS durationDays,
      CAST(PricePaise AS VARCHAR(20)) AS pricePaise,
      Description AS description,
      MaxDevices AS maxDevices,
      IncludedModulesJson AS includedModulesJson,
      Active AS active,
      CreatedAt AS createdAt
    FROM dbo.SubscriptionPlans
    ORDER BY DurationDays ASC, Name ASC;
  `);

  return res.recordset.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    durationDays: r.durationDays as number,
    pricePaise: Number(r.pricePaise),
    description: (r.description as string | null) ?? null,
    maxDevices: r.maxDevices as number,
    includedModules: JSON.parse(String(r.includedModulesJson)) as string[],
    active: Boolean(r.active),
    createdAt: new Date(r.createdAt as string | Date).toISOString(),
  }));
}

export async function createSubscriptionPlan(rawInput: unknown, adminUserId: string) {
  const input = createPlanSchema.parse(rawInput);
  const pool = await connectLicensingSQLServer();

  try {
    const res = await pool
      .request()
      .input("name", sql.NVarChar(100), input.name)
      .input("durationDays", sql.Int, input.durationDays)
      .input("pricePaise", sql.BigInt, input.pricePaise)
      .input("description", sql.NVarChar(500), input.description ?? null)
      .input("maxDevices", sql.Int, input.maxDevices)
      .input("modules", sql.NVarChar(2000), JSON.stringify(input.includedModules))
      .query<{ PlanId: string }>(`
        INSERT INTO dbo.SubscriptionPlans (Name, DurationDays, PricePaise, Description, MaxDevices, IncludedModulesJson, Active)
        OUTPUT CAST(INSERTED.PlanId AS VARCHAR(20)) AS PlanId
        VALUES (@name, @durationDays, @pricePaise, @description, @maxDevices, @modules, 1);
      `);

    const planId = res.recordset[0]?.PlanId ?? null;
    await writeAdminAudit(pool, {
      adminUserId,
      action: "PLAN_CREATE",
      entityType: "SubscriptionPlan",
      entityId: planId,
      reference: input.name,
    });
    return { id: planId, ...input };
  } catch (error) {
    if (extractSqlError(error) === 2627 || extractSqlError(error) === 2601) {
      throw new AppError("A plan with this name already exists.", "PLAN_DUPLICATE", 409);
    }
    throw error;
  }
}

export async function listClinics(search = "", status = "") {
  const pool = await connectLicensingSQLServer();
  const req = pool.request();
  const conds: string[] = [];

  if (search.trim()) {
    req.input("searchLike", sql.NVarChar(160), `%${search.trim()}%`);
    conds.push("(c.ClinicName LIKE @searchLike OR c.ClinicCode LIKE @searchLike OR c.RegisteredEmail LIKE @searchLike OR c.DoctorName LIKE @searchLike)");
  }
  if (status && ["ACTIVE", "SUSPENDED", "ARCHIVED"].includes(status)) {
    req.input("status", sql.NVarChar(20), status);
    conds.push("c.Status = @status");
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const res = await req.query(`
    SELECT TOP (100)
      CAST(c.ClinicId AS VARCHAR(20)) AS id,
      c.ClinicCode AS clinicCode,
      c.ClinicName AS clinicName,
      c.DoctorName AS doctorName,
      c.RegisteredEmail AS registeredEmail,
      c.Status AS clinicStatus,
      c.CreatedAt AS createdAt,
      CAST(s.SubscriptionId AS VARCHAR(20)) AS subscriptionId,
      p.Name AS planName,
      s.StartDate AS startDate,
      s.EndDate AS endDate,
      s.Status AS subscriptionStatus,
      s.MaxDevices AS maxDevices,
      (SELECT COUNT(*) FROM dbo.DeviceActivations d WHERE d.ClinicId = c.ClinicId AND d.Status = 'ACTIVE') AS activeDevices
    FROM dbo.Clinics c
    OUTER APPLY (
      SELECT TOP (1) * FROM dbo.Subscriptions sub WHERE sub.ClinicId = c.ClinicId ORDER BY sub.CreatedAt DESC
    ) s
    LEFT JOIN dbo.SubscriptionPlans p ON p.PlanId = s.PlanId
    ${where}
    ORDER BY c.CreatedAt DESC;
  `);

  return res.recordset.map((r) => ({
    ...r,
    subscriptionStatus:
      r.startDate && r.endDate
        ? deriveSubscriptionStatus(new Date(r.startDate), new Date(r.endDate), String(r.subscriptionStatus))
        : "EXPIRED",
  }));
}

export async function createClinicWithProvisioning(rawInput: unknown, adminUserId: string) {
  const input = createClinicSchema.parse(rawInput);
  const email = input.registeredEmail.trim().toLowerCase();
  const startDate = toUtcStart(input.startDate);
  const endDate = toUtcEnd(input.endDate);
  const initialStatus = startDate.getTime() > Date.now() ? "SCHEDULED" : "ACTIVE";
  const clinicCode = `CLN-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const passwordHash = await hash(input.doctorPassword, 12);
  const { rawKey, prefix } = generateActivationKey();
  const keyHash = hashActivationKey(rawKey);

  const pool = await connectLicensingSQLServer();
  const tx = new sql.Transaction(pool);

  try {
    await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const clinicRes = await new sql.Request(tx)
      .input("clinicCode", sql.NVarChar(32), clinicCode)
      .input("clinicName", sql.NVarChar(160), input.clinicName)
      .input("doctorName", sql.NVarChar(120), input.doctorName)
      .input("email", sql.NVarChar(254), email)
      .input("phone", sql.NVarChar(32), input.phone ?? null)
      .input("address", sql.NVarChar(500), input.address ?? null)
      .input("city", sql.NVarChar(100), input.city ?? null)
      .input("state", sql.NVarChar(100), input.state ?? null)
      .input("pinCode", sql.NVarChar(20), input.pinCode ?? null)
      .input("adminId", sql.BigInt, adminUserId)
      .query<{ ClinicId: string }>(`
        INSERT INTO dbo.Clinics (ClinicCode, ClinicName, DoctorName, RegisteredEmail, Phone, Address, City, State, PinCode, Status, CreatedByAdminId)
        OUTPUT CAST(INSERTED.ClinicId AS VARCHAR(20)) AS ClinicId
        VALUES (@clinicCode, @clinicName, @doctorName, @email, @phone, @address, @city, @state, @pinCode, 'ACTIVE', @adminId);
      `);

    const clinicId = clinicRes.recordset[0]!.ClinicId;

    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("name", sql.NVarChar(120), input.doctorName)
      .input("email", sql.NVarChar(254), email)
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .query(`
        INSERT INTO dbo.DoctorAccounts (ClinicId, Name, Email, PasswordHash, MustChangePassword, Active)
        VALUES (@clinicId, @name, @email, @passwordHash, 1, 1);
      `);

    const subRes = await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("planId", sql.BigInt, input.planId)
      .input("startDate", sql.DateTime2, startDate)
      .input("endDate", sql.DateTime2, endDate)
      .input("maxDevices", sql.Int, input.maxDevices)
      .input("status", sql.NVarChar(20), initialStatus)
      .query<{ SubscriptionId: string }>(`
        INSERT INTO dbo.Subscriptions (ClinicId, PlanId, StartDate, EndDate, MaxDevices, Status)
        OUTPUT CAST(INSERTED.SubscriptionId AS VARCHAR(20)) AS SubscriptionId
        VALUES (@clinicId, @planId, @startDate, @endDate, @maxDevices, @status);
      `);

    const subscriptionId = subRes.recordset[0]!.SubscriptionId;

    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("subscriptionId", sql.BigInt, subscriptionId)
      .input("keyHash", sql.NVarChar(128), keyHash)
      .input("keyPrefix", sql.NVarChar(16), prefix)
      .input("adminId", sql.BigInt, adminUserId)
      .query(`
        INSERT INTO dbo.LicenseKeys (ClinicId, SubscriptionId, KeyHash, KeyPrefix, Status, CreatedByAdminId)
        VALUES (@clinicId, @subscriptionId, @keyHash, @keyPrefix, 'GENERATED', @adminId);
      `);

    await writeAdminAudit(tx, {
      adminUserId,
      action: "CLINIC_CREATE",
      entityType: "Clinic",
      entityId: clinicId,
      reference: clinicCode,
    });

    await tx.commit();

    // Return raw activation key ONCE at generation time. It is never stored in plaintext.
    return {
      clinicId,
      clinicCode,
      subscriptionId,
      activationKey: rawKey,
      keyPrefix: prefix,
    };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    const code = extractSqlError(error);
    if (code === 2627 || code === 2601) {
      throw new AppError("A clinic or doctor account with this email already exists.", "EMAIL_DUPLICATE", 409);
    }
    throw error;
  }
}

export async function getClinicDetails(clinicId: string) {
  if (!/^\d{1,19}$/.test(clinicId)) {
    throw new AppError("Invalid clinic identifier.", "INVALID_ID", 400);
  }
  const pool = await connectLicensingSQLServer();
  const [clinicRes, subRes, keysRes, devicesRes, renewalsRes, verificationsRes] = await Promise.all([
    pool.request().input("clinicId", sql.BigInt, clinicId).query(`
      SELECT TOP (1)
        CAST(ClinicId AS VARCHAR(20)) AS id,
        ClinicCode AS clinicCode,
        ClinicName AS clinicName,
        DoctorName AS doctorName,
        RegisteredEmail AS registeredEmail,
        Phone AS phone,
        Address AS address,
        City AS city,
        State AS state,
        PinCode AS pinCode,
        Timezone AS timezone,
        Status AS status,
        CreatedAt AS createdAt,
        UpdatedAt AS updatedAt
      FROM dbo.Clinics WHERE ClinicId = @clinicId;
    `),
    pool.request().input("clinicId", sql.BigInt, clinicId).query(`
      SELECT TOP (1)
        CAST(s.SubscriptionId AS VARCHAR(20)) AS id,
        CAST(s.PlanId AS VARCHAR(20)) AS planId,
        p.Name AS planName,
        s.StartDate AS startDate,
        s.EndDate AS endDate,
        s.MaxDevices AS maxDevices,
        s.Status AS status,
        s.SuspendedReason AS suspendedReason,
        s.SuspendedAt AS suspendedAt
      FROM dbo.Subscriptions s
      INNER JOIN dbo.SubscriptionPlans p ON p.PlanId = s.PlanId
      WHERE s.ClinicId = @clinicId
      ORDER BY s.CreatedAt DESC;
    `),
    pool.request().input("clinicId", sql.BigInt, clinicId).query(`
      SELECT
        CAST(LicenseKeyId AS VARCHAR(20)) AS id,
        KeyPrefix AS keyPrefix,
        Status AS status,
        ActivatedAt AS activatedAt,
        RevokedAt AS revokedAt,
        RevokedReason AS revokedReason,
        CreatedAt AS createdAt
      FROM dbo.LicenseKeys WHERE ClinicId = @clinicId ORDER BY CreatedAt DESC;
    `),
    pool.request().input("clinicId", sql.BigInt, clinicId).query(`
      SELECT
        CAST(DeviceActivationId AS VARCHAR(20)) AS id,
        DeviceId AS deviceId,
        DeviceLabel AS deviceLabel,
        AppVersion AS appVersion,
        Status AS status,
        ActivatedAt AS activatedAt,
        LastVerifiedAt AS lastVerifiedAt,
        RevokedAt AS revokedAt
      FROM dbo.DeviceActivations WHERE ClinicId = @clinicId ORDER BY ActivatedAt DESC;
    `),
    pool.request().input("clinicId", sql.BigInt, clinicId).query(`
      SELECT
        CAST(r.RenewalId AS VARCHAR(20)) AS id,
        p.Name AS newPlanName,
        r.PreviousStartDate AS previousStartDate,
        r.PreviousEndDate AS previousEndDate,
        r.NewStartDate AS newStartDate,
        r.NewEndDate AS newEndDate,
        r.Notes AS notes,
        r.RenewedAt AS renewedAt
      FROM dbo.SubscriptionRenewals r
      INNER JOIN dbo.SubscriptionPlans p ON p.PlanId = r.NewPlanId
      WHERE r.ClinicId = @clinicId ORDER BY r.RenewedAt DESC;
    `),
    pool.request().input("clinicId", sql.BigInt, clinicId).query(`
      SELECT TOP (25)
        CAST(VerificationId AS VARCHAR(20)) AS id,
        DeviceId AS deviceId,
        EventType AS eventType,
        Outcome AS outcome,
        ReasonCode AS reasonCode,
        VerifiedAt AS verifiedAt
      FROM dbo.LicenseVerifications WHERE ClinicId = @clinicId ORDER BY VerifiedAt DESC;
    `),
  ]);

  const clinic = clinicRes.recordset[0];
  if (!clinic) throw new AppError("Clinic was not found.", "CLINIC_NOT_FOUND", 404);

  const subscription = subRes.recordset[0]
    ? {
        ...subRes.recordset[0],
        effectiveStatus: deriveSubscriptionStatus(
          new Date(subRes.recordset[0].startDate),
          new Date(subRes.recordset[0].endDate),
          String(subRes.recordset[0].status),
        ),
      }
    : null;

  return {
    clinic,
    subscription,
    keys: keysRes.recordset,
    devices: devicesRes.recordset,
    renewals: renewalsRes.recordset,
    verifications: verificationsRes.recordset,
  };
}

export async function renewClinicSubscription(clinicId: string, rawInput: unknown, adminUserId: string) {
  const input = renewSubscriptionSchema.parse(rawInput);
  const newStart = toUtcStart(input.startDate);
  const newEnd = toUtcEnd(input.endDate);
  const nextStatus = newStart.getTime() > Date.now() ? "SCHEDULED" : "ACTIVE";

  const pool = await connectLicensingSQLServer();
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const subRes = await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .query<{
        SubscriptionId: string;
        PlanId: string;
        StartDate: Date;
        EndDate: Date;
        MaxDevices: number;
      }>(`
        SELECT TOP (1)
          CAST(SubscriptionId AS VARCHAR(20)) AS SubscriptionId,
          CAST(PlanId AS VARCHAR(20)) AS PlanId,
          StartDate,
          EndDate,
          MaxDevices
        FROM dbo.Subscriptions WITH (UPDLOCK)
        WHERE ClinicId = @clinicId
        ORDER BY CreatedAt DESC;
      `);

    const sub = subRes.recordset[0];
    if (!sub) throw new AppError("Subscription not found for clinic.", "SUBSCRIPTION_NOT_FOUND", 404);

    await new sql.Request(tx)
      .input("subscriptionId", sql.BigInt, sub.SubscriptionId)
      .input("planId", sql.BigInt, input.planId)
      .input("startDate", sql.DateTime2, newStart)
      .input("endDate", sql.DateTime2, newEnd)
      .input("maxDevices", sql.Int, input.maxDevices ?? sub.MaxDevices)
      .input("status", sql.NVarChar(20), nextStatus)
      .query(`
        UPDATE dbo.Subscriptions
        SET PlanId = @planId, StartDate = @startDate, EndDate = @endDate, MaxDevices = @maxDevices,
            Status = @status, SuspendedReason = NULL, SuspendedAt = NULL, SuspendedByAdminId = NULL,
            UpdatedAt = SYSUTCDATETIME()
        WHERE SubscriptionId = @subscriptionId;
      `);

    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("subscriptionId", sql.BigInt, sub.SubscriptionId)
      .input("prevPlanId", sql.BigInt, sub.PlanId)
      .input("newPlanId", sql.BigInt, input.planId)
      .input("prevStart", sql.DateTime2, sub.StartDate)
      .input("prevEnd", sql.DateTime2, sub.EndDate)
      .input("newStart", sql.DateTime2, newStart)
      .input("newEnd", sql.DateTime2, newEnd)
      .input("notes", sql.NVarChar(500), input.notes ?? null)
      .input("adminId", sql.BigInt, adminUserId)
      .query(`
        INSERT INTO dbo.SubscriptionRenewals
          (ClinicId, SubscriptionId, PreviousPlanId, NewPlanId, PreviousStartDate, PreviousEndDate, NewStartDate, NewEndDate, Notes, RenewedByAdminId)
        VALUES
          (@clinicId, @subscriptionId, @prevPlanId, @newPlanId, @prevStart, @prevEnd, @newStart, @newEnd, @notes, @adminId);
      `);

    await writeAdminAudit(tx, {
      adminUserId,
      action: "SUBSCRIPTION_RENEW",
      entityType: "Clinic",
      entityId: clinicId,
      reference: `${newStart.toISOString().slice(0, 10)}->${newEnd.toISOString().slice(0, 10)}`,
    });

    await tx.commit();
    return { subscriptionId: sub.SubscriptionId, status: nextStatus };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    throw error;
  }
}

export async function suspendClinic(clinicId: string, rawInput: unknown, adminUserId: string) {
  const input = suspendClinicSchema.parse(rawInput);
  const pool = await connectLicensingSQLServer();
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .query(`UPDATE dbo.Clinics SET Status = 'SUSPENDED', UpdatedAt = SYSUTCDATETIME() WHERE ClinicId = @clinicId;`);
    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("reason", sql.NVarChar(500), input.reason)
      .input("adminId", sql.BigInt, adminUserId)
      .query(`
        UPDATE dbo.Subscriptions
        SET Status = 'SUSPENDED', SuspendedReason = @reason, SuspendedAt = SYSUTCDATETIME(),
            SuspendedByAdminId = @adminId, UpdatedAt = SYSUTCDATETIME()
        WHERE ClinicId = @clinicId;
      `);
    await writeAdminAudit(tx, {
      adminUserId,
      action: "CLINIC_SUSPEND",
      entityType: "Clinic",
      entityId: clinicId,
      reference: input.reason.slice(0, 120),
    });
    await tx.commit();
    return { status: "SUSPENDED" };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    throw error;
  }
}

export async function reactivateClinic(clinicId: string, adminUserId: string) {
  const pool = await connectLicensingSQLServer();
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .query(`UPDATE dbo.Clinics SET Status = 'ACTIVE', UpdatedAt = SYSUTCDATETIME() WHERE ClinicId = @clinicId;`);
    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .query(`
        UPDATE dbo.Subscriptions
        SET Status = CASE WHEN StartDate > SYSUTCDATETIME() THEN 'SCHEDULED' WHEN EndDate < SYSUTCDATETIME() THEN 'EXPIRED' ELSE 'ACTIVE' END,
            SuspendedReason = NULL, SuspendedAt = NULL, SuspendedByAdminId = NULL, UpdatedAt = SYSUTCDATETIME()
        WHERE ClinicId = @clinicId AND Status = 'SUSPENDED';
      `);
    await writeAdminAudit(tx, {
      adminUserId,
      action: "CLINIC_REACTIVATE",
      entityType: "Clinic",
      entityId: clinicId,
    });
    await tx.commit();
    return { status: "ACTIVE" };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    throw error;
  }
}

export async function regenerateClinicActivationKey(clinicId: string, adminUserId: string) {
  const { rawKey, prefix } = generateActivationKey();
  const keyHash = hashActivationKey(rawKey);
  const pool = await connectLicensingSQLServer();
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    const subRes = await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .query<{ SubscriptionId: string }>(`
        SELECT TOP (1) CAST(SubscriptionId AS VARCHAR(20)) AS SubscriptionId
        FROM dbo.Subscriptions WHERE ClinicId = @clinicId ORDER BY CreatedAt DESC;
      `);
    const subId = subRes.recordset[0]?.SubscriptionId;
    if (!subId) throw new AppError("Subscription not found.", "SUBSCRIPTION_NOT_FOUND", 404);

    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("adminId", sql.BigInt, adminUserId)
      .query(`
        UPDATE dbo.LicenseKeys
        SET Status = 'REVOKED', RevokedAt = SYSUTCDATETIME(), RevokedByAdminId = @adminId, RevokedReason = 'Regenerated'
        WHERE ClinicId = @clinicId AND Status = 'GENERATED';
      `);

    await new sql.Request(tx)
      .input("clinicId", sql.BigInt, clinicId)
      .input("subscriptionId", sql.BigInt, subId)
      .input("keyHash", sql.NVarChar(128), keyHash)
      .input("keyPrefix", sql.NVarChar(16), prefix)
      .input("adminId", sql.BigInt, adminUserId)
      .query(`
        INSERT INTO dbo.LicenseKeys (ClinicId, SubscriptionId, KeyHash, KeyPrefix, Status, CreatedByAdminId)
        VALUES (@clinicId, @subscriptionId, @keyHash, @keyPrefix, 'GENERATED', @adminId);
      `);

    await writeAdminAudit(tx, {
      adminUserId,
      action: "KEY_REGENERATE",
      entityType: "Clinic",
      entityId: clinicId,
      reference: prefix,
    });
    await tx.commit();
    return { activationKey: rawKey, keyPrefix: prefix };
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    throw error;
  }
}

export async function revokeDeviceActivation(deviceActivationId: string, adminUserId: string) {
  const pool = await connectLicensingSQLServer();
  const res = await pool
    .request()
    .input("id", sql.BigInt, deviceActivationId)
    .input("adminId", sql.BigInt, adminUserId)
    .query<{ ClinicId: string; DeviceId: string }>(`
      UPDATE dbo.DeviceActivations
      SET Status = 'REVOKED', RevokedAt = SYSUTCDATETIME(), RevokedByAdminId = @adminId
      OUTPUT CAST(INSERTED.ClinicId AS VARCHAR(20)) AS ClinicId, INSERTED.DeviceId
      WHERE DeviceActivationId = @id;
    `);
  const row = res.recordset[0];
  if (!row) throw new AppError("Device activation not found.", "DEVICE_NOT_FOUND", 404);
  await writeAdminAudit(pool, {
    adminUserId,
    action: "DEVICE_REVOKE",
    entityType: "DeviceActivation",
    entityId: deviceActivationId,
    reference: row.DeviceId.slice(0, 32),
  });
  return { status: "REVOKED" };
}

export async function listAdminAuditLogs() {
  const pool = await connectLicensingSQLServer();
  const res = await pool.request().query(`
    SELECT TOP (100)
      CAST(a.AdminAuditLogId AS VARCHAR(20)) AS id,
      u.Email AS adminEmail,
      a.Action AS action,
      a.EntityType AS entityType,
      CAST(a.EntityId AS VARCHAR(20)) AS entityId,
      a.Reference AS reference,
      a.CreatedAt AS createdAt
    FROM dbo.AdminAuditLogs a
    LEFT JOIN dbo.AdminUsers u ON u.AdminUserId = a.AdminUserId
    ORDER BY a.CreatedAt DESC;
  `);
  return res.recordset;
}

/**
 * Central activation endpoint handler.
 * Verifies key hash, email, doctor password, subscription dates, status, and device limit,
 * registers device atomically, and returns an Ed25519 signed license envelope.
 */
export async function activateLicenseDevice(rawInput: unknown): Promise<SignedLicenseEnvelope> {
  const input = activateLicenseSchema.parse(rawInput);
  const email = input.email.trim().toLowerCase();
  const keyHash = hashActivationKey(input.activationKey);
  const pool = await connectLicensingSQLServer();

  const keyRes = await pool
    .request()
    .input("keyHash", sql.NVarChar(128), keyHash)
    .query<{
      LicenseKeyId: string;
      ClinicId: string;
      SubscriptionId: string;
      KeyStatus: string;
      ClinicName: string;
      RegisteredEmail: string;
      ClinicStatus: string;
      PlanName: string;
      IncludedModulesJson: string;
      StartDate: Date;
      EndDate: Date;
      MaxDevices: number;
      SubStatus: string;
    }>(`
      SELECT TOP (1)
        CAST(k.LicenseKeyId AS VARCHAR(20)) AS LicenseKeyId,
        CAST(k.ClinicId AS VARCHAR(20)) AS ClinicId,
        CAST(k.SubscriptionId AS VARCHAR(20)) AS SubscriptionId,
        k.Status AS KeyStatus,
        c.ClinicName,
        c.RegisteredEmail,
        c.Status AS ClinicStatus,
        p.Name AS PlanName,
        p.IncludedModulesJson,
        s.StartDate,
        s.EndDate,
        s.MaxDevices,
        s.Status AS SubStatus
      FROM dbo.LicenseKeys k
      INNER JOIN dbo.Clinics c ON c.ClinicId = k.ClinicId
      INNER JOIN dbo.Subscriptions s ON s.SubscriptionId = k.SubscriptionId
      INNER JOIN dbo.SubscriptionPlans p ON p.PlanId = s.PlanId
      WHERE k.KeyHash = @keyHash;
    `);

  const record = keyRes.recordset[0];
  if (!record) {
    await writeVerificationLog(pool, { clinicId: null, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "INVALID_KEY" });
    throw new AppError("The activation key or credentials are invalid.", "INVALID_ACTIVATION", 401);
  }

  if (record.KeyStatus === "REVOKED") {
    await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "KEY_REVOKED" });
    throw new AppError("This activation key has been revoked. Contact support for a new key.", "KEY_REVOKED", 403);
  }

  if (record.RegisteredEmail.toLowerCase() !== email) {
    await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "EMAIL_MISMATCH" });
    throw new AppError("The activation key or credentials are invalid.", "INVALID_ACTIVATION", 401);
  }

  const docRes = await pool
    .request()
    .input("clinicId", sql.BigInt, record.ClinicId)
    .input("email", sql.NVarChar(254), email)
    .query<{ PasswordHash: string; Active: boolean }>(`
      SELECT TOP (1) PasswordHash, Active
      FROM dbo.DoctorAccounts
      WHERE ClinicId = @clinicId AND Email = @email;
    `);

  const doc = docRes.recordset[0];
  if (!doc || !doc.Active || !(await compare(input.password, doc.PasswordHash))) {
    await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "BAD_CREDENTIALS" });
    throw new AppError("The activation key or credentials are invalid.", "INVALID_ACTIVATION", 401);
  }

  const effectiveStatus = deriveSubscriptionStatus(new Date(record.StartDate), new Date(record.EndDate), record.SubStatus);
  if (record.ClinicStatus === "SUSPENDED" || effectiveStatus === "SUSPENDED") {
    await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "SUSPENDED" });
    throw new AppError("Your clinic subscription is currently suspended. Contact support.", "SUBSCRIPTION_SUSPENDED", 403);
  }
  if (effectiveStatus === "SCHEDULED") {
    await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "SCHEDULED" });
    throw new AppError(`Your subscription begins on ${new Date(record.StartDate).toISOString().slice(0, 10)}.`, "SUBSCRIPTION_SCHEDULED", 403);
  }
  if (effectiveStatus === "EXPIRED" || effectiveStatus === "CANCELLED") {
    await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "DENIED", reasonCode: "EXPIRED" });
    throw new AppError("Your subscription has expired. Contact support to renew.", "SUBSCRIPTION_EXPIRED", 403);
  }

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const existingDevice = await new sql.Request(tx)
      .input("clinicId", sql.BigInt, record.ClinicId)
      .input("deviceId", sql.NVarChar(128), input.deviceId)
      .query<{ DeviceActivationId: string; Status: string }>(`
        SELECT TOP (1) CAST(DeviceActivationId AS VARCHAR(20)) AS DeviceActivationId, Status
        FROM dbo.DeviceActivations WITH (UPDLOCK, HOLDLOCK)
        WHERE ClinicId = @clinicId AND DeviceId = @deviceId;
      `);

    const dev = existingDevice.recordset[0];
    if (dev && dev.Status === "REVOKED") {
      throw new AppError("This device has been revoked by the administrator.", "DEVICE_REVOKED", 403);
    }

    if (!dev) {
      const countRes = await new sql.Request(tx)
        .input("clinicId", sql.BigInt, record.ClinicId)
        .query<{ ActiveCount: number }>(`
          SELECT COUNT(*) AS ActiveCount
          FROM dbo.DeviceActivations WITH (UPDLOCK, HOLDLOCK)
          WHERE ClinicId = @clinicId AND Status = 'ACTIVE';
        `);
      const activeCount = countRes.recordset[0]?.ActiveCount ?? 0;
      if (activeCount >= record.MaxDevices) {
        throw new AppError("Maximum device limit reached for your subscription plan.", "DEVICE_LIMIT_REACHED", 403);
      }

      await new sql.Request(tx)
        .input("clinicId", sql.BigInt, record.ClinicId)
        .input("subscriptionId", sql.BigInt, record.SubscriptionId)
        .input("deviceId", sql.NVarChar(128), input.deviceId)
        .input("deviceLabel", sql.NVarChar(160), input.deviceLabel ?? null)
        .input("appVersion", sql.NVarChar(40), input.appVersion ?? null)
        .query(`
          INSERT INTO dbo.DeviceActivations (ClinicId, SubscriptionId, DeviceId, DeviceLabel, AppVersion, Status, ActivatedAt, LastVerifiedAt)
          VALUES (@clinicId, @subscriptionId, @deviceId, @deviceLabel, @appVersion, 'ACTIVE', SYSUTCDATETIME(), SYSUTCDATETIME());
        `);
    } else {
      await new sql.Request(tx)
        .input("id", sql.BigInt, dev.DeviceActivationId)
        .input("appVersion", sql.NVarChar(40), input.appVersion ?? null)
        .query(`
          UPDATE dbo.DeviceActivations
          SET Status = 'ACTIVE', LastVerifiedAt = SYSUTCDATETIME(), AppVersion = COALESCE(@appVersion, AppVersion)
          WHERE DeviceActivationId = @id;
        `);
    }

    await new sql.Request(tx)
      .input("keyId", sql.BigInt, record.LicenseKeyId)
      .query(`
        UPDATE dbo.LicenseKeys
        SET Status = 'ACTIVATED', ActivatedAt = COALESCE(ActivatedAt, SYSUTCDATETIME())
        WHERE LicenseKeyId = @keyId;
      `);

    await tx.commit();
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // ignore
    }
    throw error;
  }

  await writeVerificationLog(pool, { clinicId: record.ClinicId, deviceId: input.deviceId, eventType: "ACTIVATE", outcome: "SUCCESS" });

  return signLicenseEntitlement(
    {
      licenseId: record.SubscriptionId,
      clinicId: record.ClinicId,
      clinicName: record.ClinicName,
      deviceId: input.deviceId,
      planName: record.PlanName,
      startDate: new Date(record.StartDate).toISOString(),
      expiryDate: new Date(record.EndDate).toISOString(),
      permittedModules: JSON.parse(record.IncludedModulesJson) as string[],
      maxDevices: record.MaxDevices,
      issuedAt: new Date().toISOString(),
      version: 1,
    },
    getPrivateKeyPem(),
  );
}

export async function verifyLicenseDevice(rawInput: unknown): Promise<SignedLicenseEnvelope> {
  const input = verifyLicenseSchema.parse(rawInput);
  const pool = await connectLicensingSQLServer();

  const res = await pool
    .request()
    .input("clinicId", sql.BigInt, input.clinicId)
    .input("deviceId", sql.NVarChar(128), input.deviceId)
    .query<{
      DeviceActivationId: string;
      DeviceStatus: string;
      ClinicName: string;
      ClinicStatus: string;
      SubscriptionId: string;
      PlanName: string;
      IncludedModulesJson: string;
      StartDate: Date;
      EndDate: Date;
      MaxDevices: number;
      SubStatus: string;
    }>(`
      SELECT TOP (1)
        CAST(d.DeviceActivationId AS VARCHAR(20)) AS DeviceActivationId,
        d.Status AS DeviceStatus,
        c.ClinicName,
        c.Status AS ClinicStatus,
        CAST(s.SubscriptionId AS VARCHAR(20)) AS SubscriptionId,
        p.Name AS PlanName,
        p.IncludedModulesJson,
        s.StartDate,
        s.EndDate,
        s.MaxDevices,
        s.Status AS SubStatus
      FROM dbo.DeviceActivations d
      INNER JOIN dbo.Clinics c ON c.ClinicId = d.ClinicId
      INNER JOIN dbo.Subscriptions s ON s.ClinicId = c.ClinicId
      INNER JOIN dbo.SubscriptionPlans p ON p.PlanId = s.PlanId
      WHERE d.ClinicId = @clinicId AND d.DeviceId = @deviceId
      ORDER BY s.CreatedAt DESC;
    `);

  const row = res.recordset[0];
  if (!row || row.DeviceStatus !== "ACTIVE") {
    await writeVerificationLog(pool, { clinicId: input.clinicId, deviceId: input.deviceId, eventType: "VERIFY", outcome: "DENIED", reasonCode: "DEVICE_INVALID" });
    throw new AppError("This device is no longer authorized.", "DEVICE_REVOKED", 403);
  }

  const effectiveStatus = deriveSubscriptionStatus(new Date(row.StartDate), new Date(row.EndDate), row.SubStatus);
  if (row.ClinicStatus === "SUSPENDED" || effectiveStatus !== "ACTIVE") {
    await writeVerificationLog(pool, { clinicId: input.clinicId, deviceId: input.deviceId, eventType: "VERIFY", outcome: "DENIED", reasonCode: effectiveStatus });
    throw new AppError(`Subscription status is ${effectiveStatus}.`, `SUBSCRIPTION_${effectiveStatus}`, 403);
  }

  await pool
    .request()
    .input("id", sql.BigInt, row.DeviceActivationId)
    .input("appVersion", sql.NVarChar(40), input.appVersion ?? null)
    .query(`
      UPDATE dbo.DeviceActivations
      SET LastVerifiedAt = SYSUTCDATETIME(), AppVersion = COALESCE(@appVersion, AppVersion)
      WHERE DeviceActivationId = @id;
    `);

  await writeVerificationLog(pool, { clinicId: input.clinicId, deviceId: input.deviceId, eventType: "VERIFY", outcome: "SUCCESS" });

  return signLicenseEntitlement(
    {
      licenseId: row.SubscriptionId,
      clinicId: input.clinicId,
      clinicName: row.ClinicName,
      deviceId: input.deviceId,
      planName: row.PlanName,
      startDate: new Date(row.StartDate).toISOString(),
      expiryDate: new Date(row.EndDate).toISOString(),
      permittedModules: JSON.parse(row.IncludedModulesJson) as string[],
      maxDevices: row.MaxDevices,
      issuedAt: new Date().toISOString(),
      version: 1,
    },
    getPrivateKeyPem(),
  );
}
