import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { CLINIC_TIMEZONE, formatFullName, isValidBigIntId } from "@/modules/patients/schemas";

export const VISIT_STATUSES = ["WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELLED"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export interface OpdVisitRecord {
  id: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  patientGender: string;
  patientAllergies: string | null;
  visitDateKey: string;
  tokenNumber: number;
  visitAt: string;
  status: VisitStatus;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function getClinicTodayDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const createVisitSchema = z.object({
  patientId: z.string().refine(isValidBigIntId, "Invalid patient identifier."),
  reason: z
    .string()
    .max(4000, "Visit reason must be at most 4000 characters.")
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
});

export const updateVisitStatusSchema = z.object({
  status: z.enum(VISIT_STATUSES),
});

export const listVisitsQuerySchema = z.object({
  date: z
    .string()
    .optional()
    .transform((v) => (v && DATE_ONLY_REGEX.test(v) ? v : getClinicTodayDateKey())),
  status: z
    .union([z.enum(VISIT_STATUSES), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined)),
});

const ALLOWED_TRANSITIONS: Record<VisitStatus, readonly VisitStatus[]> = {
  WAITING: ["IN_CONSULTATION", "COMPLETED", "CANCELLED"],
  IN_CONSULTATION: ["COMPLETED", "CANCELLED", "WAITING"],
  COMPLETED: [],
  CANCELLED: [],
};

export function isAllowedVisitTransition(from: VisitStatus, to: VisitStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

type VisitQueryRow = {
  VisitId: string;
  PatientId: string;
  PatientNumber: string;
  FirstName: string;
  LastName: string | null;
  Phone: string | null;
  Gender: string;
  Allergies: string | null;
  VisitDateKey: Date | string;
  TokenNumber: number;
  VisitAt: Date | string;
  Status: VisitStatus;
  Reason: string | null;
  CreatedAt: Date | string;
  UpdatedAt: Date | string;
};

function toDateOnly(value: Date | string): string {
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : value;
  }
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, "0");
  const d = String(value.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toIso(value: Date | string): string {
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return value.toISOString();
}

function mapVisitRow(row: VisitQueryRow): OpdVisitRecord {
  return {
    id: row.VisitId,
    patientId: row.PatientId,
    patientNumber: row.PatientNumber,
    patientName: formatFullName(row.FirstName, row.LastName),
    patientPhone: row.Phone,
    patientGender: row.Gender,
    patientAllergies: row.Allergies,
    visitDateKey: toDateOnly(row.VisitDateKey),
    tokenNumber: row.TokenNumber,
    visitAt: toIso(row.VisitAt),
    status: row.Status,
    reason: row.Reason,
    createdAt: toIso(row.CreatedAt),
    updatedAt: toIso(row.UpdatedAt),
  };
}

export async function listOpdVisits(rawQuery: unknown): Promise<{ date: string; items: OpdVisitRecord[] }> {
  const query = listVisitsQuerySchema.parse(rawQuery);
  const pool = await connectSQLServer();
  const request = pool.request().input("visitDate", sql.Date, query.date);

  let statusFilter = "";
  if (query.status) {
    request.input("status", sql.NVarChar(30), query.status);
    statusFilter = "AND v.Status = @status";
  }

  const result = await request.query<VisitQueryRow>(`
    SELECT
      CAST(v.VisitId AS VARCHAR(20)) AS VisitId,
      CAST(v.PatientId AS VARCHAR(20)) AS PatientId,
      p.PatientNumber,
      p.FirstName,
      p.LastName,
      p.Phone,
      p.Gender,
      p.Allergies,
      v.VisitDateKey,
      v.TokenNumber,
      v.VisitAt,
      v.Status,
      v.Reason,
      v.CreatedAt,
      v.UpdatedAt
    FROM dbo.Visits AS v
    INNER JOIN dbo.Patients AS p ON p.PatientId = v.PatientId
    WHERE v.VisitDateKey = @visitDate
      ${statusFilter}
    ORDER BY v.TokenNumber ASC;
  `);

  return {
    date: query.date,
    items: result.recordset.map(mapVisitRow),
  };
}

/**
 * Atomically allocates today's (Asia/Kolkata) sequential token in dbo.TokenCounters
 * using UPDLOCK + HOLDLOCK inside a transaction to prevent duplicate tokens under concurrency.
 */
export async function createOpdVisit(rawInput: unknown, actorUserId: string): Promise<OpdVisitRecord> {
  const input = createVisitSchema.parse(rawInput);
  const dateKey = getClinicTodayDateKey();

  let transaction: InstanceType<typeof sql.Transaction> | null = null;
  try {
    const pool = await connectSQLServer();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    // 1. Verify patient exists and is active (not archived)
    const patientCheck = await new sql.Request(transaction)
      .input("patientId", sql.BigInt, input.patientId)
      .query<{
        PatientId: string;
        PatientNumber: string;
        FirstName: string;
        LastName: string | null;
        Phone: string | null;
        Gender: string;
        Allergies: string | null;
        ArchivedAt: Date | string | null;
      }>(`
        SELECT TOP (1)
          CAST(PatientId AS VARCHAR(20)) AS PatientId,
          PatientNumber,
          FirstName,
          LastName,
          Phone,
          Gender,
          Allergies,
          ArchivedAt
        FROM dbo.Patients
        WHERE PatientId = @patientId;
      `);

    const patient = patientCheck.recordset[0];
    if (!patient) {
      throw new AppError("Patient was not found.", "PATIENT_NOT_FOUND", 404);
    }
    if (patient.ArchivedAt) {
      throw new AppError(
        "Archived patients cannot start a new OPD visit. Restore the patient first.",
        "PATIENT_ARCHIVED",
        409,
      );
    }

    // 1b. Prevent duplicate active tokens for the same patient on the same day
    const duplicateCheck = await new sql.Request(transaction)
      .input("patientId", sql.BigInt, input.patientId)
      .input("dateKey", sql.Date, dateKey)
      .query<{ TokenNumber: number; Status: VisitStatus }>(`
        SELECT TOP (1) TokenNumber, Status
        FROM dbo.Visits WITH (UPDLOCK, HOLDLOCK)
        WHERE PatientId = @patientId
          AND VisitDateKey = @dateKey
          AND Status IN ('WAITING', 'IN_CONSULTATION')
        ORDER BY TokenNumber DESC;
      `);

    const activeVisit = duplicateCheck.recordset[0];
    if (activeVisit) {
      throw new AppError(
        `This patient already has an active OPD token (#${activeVisit.TokenNumber}, ${activeVisit.Status}) for today.`,
        "DUPLICATE_ACTIVE_VISIT",
        409,
      );
    }

    // 2. Atomically increment daily token counter for clinic local date
    const tokenResult = await new sql.Request(transaction)
      .input("dateKey", sql.Date, dateKey)
      .query<{ NextToken: number }>(`
        DECLARE @next INT;

        IF EXISTS (SELECT 1 FROM dbo.TokenCounters WITH (UPDLOCK, HOLDLOCK) WHERE DateKey = @dateKey)
        BEGIN
          UPDATE dbo.TokenCounters
          SET
            @next = LastToken + 1,
            LastToken = LastToken + 1,
            UpdatedAt = SYSDATETIME()
          WHERE DateKey = @dateKey;
        END
        ELSE
        BEGIN
          SET @next = 1;
          INSERT INTO dbo.TokenCounters (DateKey, LastToken, CreatedAt, UpdatedAt)
          VALUES (@dateKey, @next, SYSDATETIME(), SYSDATETIME());
        END;

        SELECT @next AS NextToken;
      `);

    const tokenNumber = tokenResult.recordset[0]?.NextToken;
    if (!tokenNumber || tokenNumber < 1) {
      throw new AppError("Could not allocate daily token.", "TOKEN_ALLOCATION_FAILED", 500);
    }

    // 3. Create visit linked to existing PatientId
    const inserted = await new sql.Request(transaction)
      .input("patientId", sql.BigInt, input.patientId)
      .input("visitDateKey", sql.Date, dateKey)
      .input("tokenNumber", sql.Int, tokenNumber)
      .input("reason", sql.NVarChar(4000), input.reason)
      .query<{
        VisitId: string;
        VisitAt: Date | string;
        CreatedAt: Date | string;
        UpdatedAt: Date | string;
      }>(`
        INSERT INTO dbo.Visits (PatientId, VisitDateKey, TokenNumber, VisitAt, Status, Reason, CreatedAt, UpdatedAt)
        OUTPUT
          CAST(INSERTED.VisitId AS VARCHAR(20)) AS VisitId,
          INSERTED.VisitAt,
          INSERTED.CreatedAt,
          INSERTED.UpdatedAt
        VALUES (@patientId, @visitDateKey, @tokenNumber, SYSDATETIME(), 'WAITING', @reason, SYSDATETIME(), SYSDATETIME());
      `);

    const visit = inserted.recordset[0];
    if (!visit) {
      throw new AppError("Visit could not be created.", "CREATE_FAILED", 500);
    }

    // 4. Write metadata-only audit log
    const actorId = isValidBigIntId(actorUserId) ? actorUserId : null;
    await new sql.Request(transaction)
      .input("userId", sql.BigInt, actorId)
      .input("action", sql.NVarChar(40), "VISIT_CREATE")
      .input("entityType", sql.NVarChar(60), "Visit")
      .input("entityId", sql.BigInt, visit.VisitId)
      .input("reference", sql.NVarChar(120), `${patient.PatientNumber}#${tokenNumber}`)
      .query(`
        INSERT INTO dbo.AuditLogs (UserId, Action, EntityType, EntityId, Reference, CreatedAt)
        VALUES (@userId, @action, @entityType, @entityId, @reference, SYSUTCDATETIME());
      `);

    await transaction.commit();
    transaction = null;

    return {
      id: visit.VisitId,
      patientId: patient.PatientId,
      patientNumber: patient.PatientNumber,
      patientName: formatFullName(patient.FirstName, patient.LastName),
      patientPhone: patient.Phone,
      patientGender: patient.Gender,
      patientAllergies: patient.Allergies,
      visitDateKey: dateKey,
      tokenNumber,
      visitAt: toIso(visit.VisitAt),
      status: "WAITING",
      reason: input.reason,
      createdAt: toIso(visit.CreatedAt),
      updatedAt: toIso(visit.UpdatedAt),
    };
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve original error
      }
    }
    throw error;
  }
}

export async function updateOpdVisitStatus(
  visitId: string,
  rawInput: unknown,
  actorUserId: string,
): Promise<{ id: string; status: VisitStatus; updatedAt: string }> {
  if (!isValidBigIntId(visitId)) {
    throw new AppError("Invalid visit identifier.", "INVALID_VISIT_ID", 400);
  }
  const input = updateVisitStatusSchema.parse(rawInput);

  let transaction: InstanceType<typeof sql.Transaction> | null = null;
  try {
    const pool = await connectSQLServer();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const existing = await new sql.Request(transaction)
      .input("visitId", sql.BigInt, visitId)
      .query<{ Status: VisitStatus; TokenNumber: number }>(`
        SELECT TOP (1) Status, TokenNumber
        FROM dbo.Visits WITH (UPDLOCK)
        WHERE VisitId = @visitId;
      `);

    const row = existing.recordset[0];
    if (!row) {
      throw new AppError("OPD visit was not found.", "VISIT_NOT_FOUND", 404);
    }

    if (!isAllowedVisitTransition(row.Status, input.status)) {
      throw new AppError(
        `Cannot change visit status from ${row.Status} to ${input.status}.`,
        "INVALID_STATUS_TRANSITION",
        409,
      );
    }

    const updated = await new sql.Request(transaction)
      .input("visitId", sql.BigInt, visitId)
      .input("status", sql.NVarChar(30), input.status)
      .query<{ UpdatedAt: Date | string }>(`
        UPDATE dbo.Visits
        SET Status = @status, UpdatedAt = SYSDATETIME()
        OUTPUT INSERTED.UpdatedAt
        WHERE VisitId = @visitId;
      `);

    const actorId = isValidBigIntId(actorUserId) ? actorUserId : null;
    await new sql.Request(transaction)
      .input("userId", sql.BigInt, actorId)
      .input("action", sql.NVarChar(40), "VISIT_STATUS_UPDATE")
      .input("entityType", sql.NVarChar(60), "Visit")
      .input("entityId", sql.BigInt, visitId)
      .input("reference", sql.NVarChar(120), `${input.status}#${row.TokenNumber}`)
      .query(`
        INSERT INTO dbo.AuditLogs (UserId, Action, EntityType, EntityId, Reference, CreatedAt)
        VALUES (@userId, @action, @entityType, @entityId, @reference, SYSUTCDATETIME());
      `);

    await transaction.commit();
    transaction = null;

    return {
      id: visitId,
      status: input.status,
      updatedAt: toIso(updated.recordset[0]?.UpdatedAt ?? new Date()),
    };
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve original error
      }
    }
    throw error;
  }
}

export async function getClinicDashboardSummary() {
  const dateKey = getClinicTodayDateKey();
  const pool = await connectSQLServer();

  const [patientRes, visitRes] = await Promise.all([
    pool.request().input("today", sql.Date, dateKey).query<{
      TotalActive: string;
      NewToday: string;
    }>(`
      SELECT
        CAST(SUM(CASE WHEN ArchivedAt IS NULL THEN 1 ELSE 0 END) AS VARCHAR(20)) AS TotalActive,
        CAST(SUM(CASE WHEN CONVERT(DATE, CreatedAt) = @today THEN 1 ELSE 0 END) AS VARCHAR(20)) AS NewToday
      FROM dbo.Patients;
    `),
    pool.request().input("today", sql.Date, dateKey).query<{
      TotalToday: string;
      Waiting: string;
      InConsultation: string;
      Completed: string;
    }>(`
      SELECT
        CAST(COUNT_BIG(*) AS VARCHAR(20)) AS TotalToday,
        CAST(SUM(CASE WHEN Status = 'WAITING' THEN 1 ELSE 0 END) AS VARCHAR(20)) AS Waiting,
        CAST(SUM(CASE WHEN Status = 'IN_CONSULTATION' THEN 1 ELSE 0 END) AS VARCHAR(20)) AS InConsultation,
        CAST(SUM(CASE WHEN Status = 'COMPLETED' THEN 1 ELSE 0 END) AS VARCHAR(20)) AS Completed
      FROM dbo.Visits
      WHERE VisitDateKey = @today;
    `),
  ]);

  const pRow = patientRes.recordset[0];
  const vRow = visitRes.recordset[0];

  const queue = await listOpdVisits({ date: dateKey });

  return {
    date: dateKey,
    totalActivePatients: Number(pRow?.TotalActive ?? "0"),
    newPatientsToday: Number(pRow?.NewToday ?? "0"),
    todaysVisits: Number(vRow?.TotalToday ?? "0"),
    waitingCount: Number(vRow?.Waiting ?? "0"),
    inConsultationCount: Number(vRow?.InConsultation ?? "0"),
    completedCount: Number(vRow?.Completed ?? "0"),
    todaysQueue: queue.items.slice(0, 10),
  };
}
