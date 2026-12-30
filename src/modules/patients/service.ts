import sql from "mssql/msnodesqlv8";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import {
  CLINIC_TIMEZONE,
  calculateAgeYears,
  duplicateCheckSchema,
  escapeCsvCell,
  formatFullName,
  formatGenderLabel,
  formatPatientNumber,
  isValidBigIntId,
  normalizePhone,
  patientCreateSchema,
  patientListQuerySchema,
  patientUpdateSchema,
  type PatientListQuery,
} from "./schemas";
import type {
  BloodGroup,
  DuplicateCandidate,
  PatientConsultationSummary,
  PatientDetailResponse,
  PatientGender,
  PatientListResponse,
  PatientRecord,
  PatientStatsResponse,
  PatientTimelineEvent,
  PatientTimelineEventType,
  PatientVisitSummary,
} from "./types";

type PatientRow = {
  PatientId: string;
  PatientNumber: string;
  FirstName: string;
  LastName: string | null;
  DateOfBirth: Date | string | null;
  Gender: PatientGender;
  Phone: string | null;
  Email: string | null;
  Address: string | null;
  BloodGroup: BloodGroup | null;
  EmergencyContact: string | null;
  Allergies: string | null;
  Notes: string | null;
  ArchivedAt: Date | string | null;
  CreatedAt: Date | string;
  UpdatedAt: Date | string;
};

type DuplicateRow = {
  PatientId: string;
  PatientNumber: string;
  FirstName: string;
  LastName: string | null;
  Phone: string | null;
  Gender: PatientGender;
  DateOfBirth: Date | string | null;
  ArchivedAt: Date | string | null;
};

type VisitRow = {
  VisitId: string;
  VisitDateKey: Date | string;
  TokenNumber: number;
  VisitAt: Date | string;
  Status: string;
  Reason: string | null;
};

type ConsultationRow = {
  ConsultationId: string;
  VisitId: string;
  ChiefComplaint: string | null;
  Diagnosis: string | null;
  CreatedAt: Date | string;
};

type AuditLogRow = {
  AuditLogId: string;
  Action: string;
  Reference: string | null;
  CreatedAt: Date | string;
};

type AuditAction = "PATIENT_CREATE" | "PATIENT_UPDATE" | "PATIENT_ARCHIVE" | "PATIENT_RESTORE";

const EXPORT_MAX_ROWS = 10000;

function toDateOnlyString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
  }
  if (Number.isNaN(value.getTime())) return null;
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toIsoString(value: Date | string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return Number.isNaN(value.getTime()) ? new Date(0).toISOString() : value.toISOString();
}

function formatIstDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function mapPatientRow(row: PatientRow): PatientRecord {
  const dateOfBirth = toDateOnlyString(row.DateOfBirth);
  return {
    id: row.PatientId,
    patientNumber: row.PatientNumber,
    firstName: row.FirstName,
    lastName: row.LastName,
    fullName: formatFullName(row.FirstName, row.LastName),
    dateOfBirth,
    ageYears: calculateAgeYears(dateOfBirth),
    gender: row.Gender,
    phone: row.Phone,
    email: row.Email,
    address: row.Address,
    bloodGroup: row.BloodGroup,
    emergencyContact: row.EmergencyContact,
    allergies: row.Allergies,
    notes: row.Notes,
    archivedAt: row.ArchivedAt ? toIsoString(row.ArchivedAt) : null,
    createdAt: toIsoString(row.CreatedAt),
    updatedAt: toIsoString(row.UpdatedAt),
  };
}

function extractSqlErrorNumber(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  if ("number" in error && typeof error.number === "number") return error.number;
  if (
    "originalError" in error &&
    typeof error.originalError === "object" &&
    error.originalError !== null &&
    "info" in error.originalError &&
    typeof error.originalError.info === "object" &&
    error.originalError.info !== null &&
    "number" in error.originalError.info &&
    typeof error.originalError.info.number === "number"
  ) {
    return error.originalError.info.number;
  }
  return null;
}

export function mapPatientSqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const code = extractSqlErrorNumber(error);
  if (code === 2627 || code === 2601) {
    throw new AppError("A conflicting patient identifier already exists. Please retry.", "PATIENT_CONFLICT", 409);
  }
  if (code === 547) {
    throw new AppError("Submitted patient information violates database validation rules.", "VALIDATION_ERROR", 400);
  }
  if (code === 207 || code === 208) {
    throw new AppError("Patient database schema is incomplete. Please apply migration 002.", "SCHEMA_OUT_OF_DATE", 503);
  }
  throw error;
}

function assertValidPatientId(id: string): void {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid patient identifier.", "INVALID_PATIENT_ID", 400);
  }
}

/**
 * Strictly allow-listed ORDER BY mapping to eliminate SQL injection risk.
 */
function buildPatientOrderBy(sortBy: PatientListQuery["sortBy"], sortDir: PatientListQuery["sortDir"]): string {
  const dir = sortDir === "asc" ? "ASC" : "DESC";
  switch (sortBy) {
    case "name":
      return `ORDER BY p.FirstName ${dir}, p.LastName ${dir}, p.PatientId DESC`;
    case "patientNumber":
      return `ORDER BY p.PatientNumber ${dir}, p.PatientId DESC`;
    case "updatedAt":
      return `ORDER BY p.UpdatedAt ${dir}, p.PatientId DESC`;
    case "createdAt":
    default:
      return `ORDER BY p.CreatedAt ${dir}, p.PatientId DESC`;
  }
}

function bindAndBuildPatientFilters(
  request: InstanceType<typeof sql.Request>,
  query: PatientListQuery,
): string {
  const conditions: string[] = [];

  if (query.status === "active") {
    conditions.push("p.ArchivedAt IS NULL");
  } else if (query.status === "archived") {
    conditions.push("p.ArchivedAt IS NOT NULL");
  }

  if (query.gender) {
    request.input("gender", sql.NVarChar(10), query.gender);
    conditions.push("p.Gender = @gender");
  }

  if (query.bloodGroup) {
    request.input("bloodGroup", sql.NVarChar(10), query.bloodGroup);
    conditions.push("p.BloodGroup = @bloodGroup");
  }

  if (query.registeredFrom) {
    request.input("registeredFrom", sql.Date, query.registeredFrom);
    conditions.push("CONVERT(DATE, p.CreatedAt) >= @registeredFrom");
  }

  if (query.registeredTo) {
    request.input("registeredTo", sql.Date, query.registeredTo);
    conditions.push("CONVERT(DATE, p.CreatedAt) <= @registeredTo");
  }

  if (query.search) {
    const searchLike = `%${query.search}%`;
    const normalizedSearchPhone = normalizePhone(query.search);
    request.input("searchLike", sql.NVarChar(110), searchLike);

    if (normalizedSearchPhone) {
      request.input("phoneLike", sql.NVarChar(40), `%${normalizedSearchPhone}%`);
      conditions.push(`(
        p.PatientNumber LIKE @searchLike
        OR p.FirstName LIKE @searchLike
        OR p.LastName LIKE @searchLike
        OR CONCAT(p.FirstName, ' ', COALESCE(p.LastName, '')) LIKE @searchLike
        OR p.Phone LIKE @phoneLike
      )`);
    } else {
      conditions.push(`(
        p.PatientNumber LIKE @searchLike
        OR p.FirstName LIKE @searchLike
        OR p.LastName LIKE @searchLike
        OR CONCAT(p.FirstName, ' ', COALESCE(p.LastName, '')) LIKE @searchLike
      )`);
    }
  }

  return conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
}

function getTodayPartsInIst(now: Date = new Date()): { dateKey: string; monthStart: string } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dateKey = formatter.format(now); // YYYY-MM-DD
  const monthStart = `${dateKey.slice(0, 7)}-01`;
  return { dateKey, monthStart };
}

async function writePatientAuditLog(
  transaction: InstanceType<typeof sql.Transaction>,
  params: {
    userId: string;
    action: AuditAction;
    entityId: string;
    reference: string;
  },
): Promise<void> {
  const actorId = isValidBigIntId(params.userId) ? params.userId : null;
  await new sql.Request(transaction)
    .input("userId", sql.BigInt, actorId)
    .input("action", sql.NVarChar(40), params.action)
    .input("entityType", sql.NVarChar(60), "Patient")
    .input("entityId", sql.BigInt, params.entityId)
    .input("reference", sql.NVarChar(120), params.reference)
    .query(`
      INSERT INTO dbo.AuditLogs (UserId, Action, EntityType, EntityId, Reference, CreatedAt)
      VALUES (@userId, @action, @entityType, @entityId, @reference, SYSUTCDATETIME());
    `);
}

function mapAuditLabel(action: string): { type: PatientTimelineEventType; label: string } | null {
  switch (action) {
    case "PATIENT_CREATE":
      return { type: "PATIENT_CREATE", label: "Patient registered" };
    case "PATIENT_UPDATE":
      return { type: "PATIENT_UPDATE", label: "Patient details updated" };
    case "PATIENT_ARCHIVE":
      return { type: "PATIENT_ARCHIVE", label: "Patient archived" };
    case "PATIENT_RESTORE":
      return { type: "PATIENT_RESTORE", label: "Patient restored" };
    default:
      return null;
  }
}

export async function listPatients(rawQuery: unknown): Promise<PatientListResponse> {
  const query = patientListQuerySchema.parse(rawQuery);
  const offset = (query.page - 1) * query.pageSize;

  try {
    const pool = await connectSQLServer();
    const request = pool.request();
    const whereClause = bindAndBuildPatientFilters(request, query);
    const orderByClause = buildPatientOrderBy(query.sortBy, query.sortDir);

    request.input("offset", sql.Int, offset);
    request.input("pageSize", sql.Int, query.pageSize);

    const result = await request.query<PatientRow>(`
      SELECT
        CAST(p.PatientId AS VARCHAR(20)) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.DateOfBirth,
        p.Gender,
        p.Phone,
        p.Email,
        p.Address,
        p.BloodGroup,
        p.EmergencyContact,
        p.Allergies,
        p.Notes,
        p.ArchivedAt,
        p.CreatedAt,
        p.UpdatedAt
      FROM dbo.Patients AS p
      ${whereClause}
      ${orderByClause}
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
    `);

    const countRequest = pool.request();
    bindAndBuildPatientFilters(countRequest, query);

    const countResult = await countRequest.query<{ Total: string }>(`
      SELECT CAST(COUNT_BIG(*) AS VARCHAR(20)) AS Total
      FROM dbo.Patients AS p
      ${whereClause};
    `);

    const total = Number(countResult.recordset[0]?.Total ?? "0");
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));

    return {
      items: result.recordset.map(mapPatientRow),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages,
    };
  } catch (error) {
    mapPatientSqlError(error);
  }
}

export async function getPatientStats(): Promise<PatientStatsResponse> {
  const { dateKey, monthStart } = getTodayPartsInIst();

  try {
    const pool = await connectSQLServer();

    const patientStats = await pool
      .request()
      .input("today", sql.Date, dateKey)
      .input("monthStart", sql.Date, monthStart)
      .query<{
        TotalActive: string;
        TotalArchived: string;
        RegisteredToday: string;
        RegisteredThisMonth: string;
        HasVisits: number;
      }>(`
        SELECT
          CAST(SUM(CASE WHEN ArchivedAt IS NULL THEN 1 ELSE 0 END) AS VARCHAR(20)) AS TotalActive,
          CAST(SUM(CASE WHEN ArchivedAt IS NOT NULL THEN 1 ELSE 0 END) AS VARCHAR(20)) AS TotalArchived,
          CAST(SUM(CASE WHEN CONVERT(DATE, CreatedAt) = @today THEN 1 ELSE 0 END) AS VARCHAR(20)) AS RegisteredToday,
          CAST(SUM(CASE WHEN CONVERT(DATE, CreatedAt) >= @monthStart THEN 1 ELSE 0 END) AS VARCHAR(20)) AS RegisteredThisMonth,
          CASE WHEN OBJECT_ID('dbo.Visits', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasVisits
        FROM dbo.Patients;
      `);

    const row = patientStats.recordset[0];
    let returningPatientsToday = 0;

    if (row?.HasVisits === 1) {
      const visitsResult = await pool
        .request()
        .input("today", sql.Date, dateKey)
        .query<{ ReturningToday: string }>(`
          SELECT CAST(COUNT(DISTINCT v.PatientId) AS VARCHAR(20)) AS ReturningToday
          FROM dbo.Visits AS v
          INNER JOIN dbo.Patients AS p ON p.PatientId = v.PatientId
          WHERE v.VisitDateKey = @today
            AND CONVERT(DATE, p.CreatedAt) < @today;
        `);
      returningPatientsToday = Number(visitsResult.recordset[0]?.ReturningToday ?? "0");
    }

    return {
      totalActive: Number(row?.TotalActive ?? "0"),
      totalArchived: Number(row?.TotalArchived ?? "0"),
      registeredToday: Number(row?.RegisteredToday ?? "0"),
      registeredThisMonth: Number(row?.RegisteredThisMonth ?? "0"),
      returningPatientsToday,
    };
  } catch (error) {
    mapPatientSqlError(error);
  }
}

export async function exportPatientsCsv(rawQuery: unknown): Promise<{ csv: string; filename: string }> {
  const parsed = patientListQuerySchema.parse(rawQuery);
  // Enforce safe export: exclude archived unless explicitly requested, cap max rows.
  const exportQuery: PatientListQuery = {
    ...parsed,
    page: 1,
    pageSize: 100,
  };

  try {
    const pool = await connectSQLServer();
    const request = pool.request();
    const whereClause = bindAndBuildPatientFilters(request, exportQuery);
    const orderByClause = buildPatientOrderBy(exportQuery.sortBy, exportQuery.sortDir);

    request.input("maxRows", sql.Int, EXPORT_MAX_ROWS);

    const result = await request.query<PatientRow>(`
      SELECT TOP (@maxRows)
        CAST(p.PatientId AS VARCHAR(20)) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.DateOfBirth,
        p.Gender,
        p.Phone,
        p.Email,
        p.Address,
        p.BloodGroup,
        p.EmergencyContact,
        p.Allergies,
        p.Notes,
        p.ArchivedAt,
        p.CreatedAt,
        p.UpdatedAt
      FROM dbo.Patients AS p
      ${whereClause}
      ${orderByClause};
    `);

    const header = [
      "Patient Number",
      "Full Name",
      "Gender",
      "Age (Years)",
      "Mobile Number",
      "Blood Group",
      "Status",
      "Registered At (IST)",
    ];

    const lines = [header.map(escapeCsvCell).join(",")];

    for (const row of result.recordset) {
      const record = mapPatientRow(row);
      lines.push(
        [
          record.patientNumber,
          record.fullName,
          formatGenderLabel(record.gender),
          record.ageYears ?? "",
          record.phone ?? "",
          record.bloodGroup ?? "",
          record.archivedAt ? "Archived" : "Active",
          formatIstDateTime(record.createdAt),
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }

    const { dateKey } = getTodayPartsInIst();
    return {
      csv: lines.join("\r\n"),
      filename: `patients-${exportQuery.status}-${dateKey}.csv`,
    };
  } catch (error) {
    mapPatientSqlError(error);
  }
}

export async function findPossibleDuplicates(rawInput: unknown): Promise<DuplicateCandidate[]> {
  const input = duplicateCheckSchema.parse(rawInput);

  const hasName = input.firstName.length >= 2;
  const hasPhone = Boolean(input.phone && input.phone.replace(/\D/g, "").length >= 7);
  const hasDob = Boolean(input.dateOfBirth);

  if (!hasName && !hasPhone) {
    return [];
  }

  try {
    const pool = await connectSQLServer();
    const request = pool.request();
    const matchClauses: string[] = [];

    if (hasPhone && input.phone) {
      request.input("phone", sql.NVarChar(32), input.phone);
      matchClauses.push("p.Phone = @phone");
    }

    if (hasName) {
      request.input("firstName", sql.NVarChar(100), input.firstName);
      if (input.lastName) {
        request.input("lastName", sql.NVarChar(100), input.lastName);
        matchClauses.push("(LOWER(p.FirstName) = LOWER(@firstName) AND LOWER(COALESCE(p.LastName, '')) = LOWER(@lastName))");
      } else {
        matchClauses.push("(LOWER(p.FirstName) = LOWER(@firstName))");
      }
    }

    if (hasName && hasDob && input.dateOfBirth) {
      request.input("dateOfBirth", sql.Date, input.dateOfBirth);
      matchClauses.push("(LOWER(p.FirstName) = LOWER(@firstName) AND p.DateOfBirth = @dateOfBirth)");
    }

    let excludeClause = "";
    if (input.excludePatientId) {
      request.input("excludePatientId", sql.BigInt, input.excludePatientId);
      excludeClause = "AND p.PatientId <> @excludePatientId";
    }

    const result = await request.query<DuplicateRow>(`
      SELECT TOP (10)
        CAST(p.PatientId AS VARCHAR(20)) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.Phone,
        p.Gender,
        p.DateOfBirth,
        p.ArchivedAt
      FROM dbo.Patients AS p
      WHERE (${matchClauses.join(" OR ")})
        ${excludeClause}
      ORDER BY p.ArchivedAt ASC, p.CreatedAt DESC;
    `);

    const lowerFirst = input.firstName.toLowerCase();
    const lowerLast = (input.lastName ?? "").toLowerCase();

    return result.recordset.map((row) => {
      const dob = toDateOnlyString(row.DateOfBirth);
      const matchReasons: string[] = [];

      if (hasPhone && input.phone && row.Phone === input.phone) {
        matchReasons.push("Same mobile number");
      }
      if (
        hasName &&
        row.FirstName.toLowerCase() === lowerFirst &&
        (!input.lastName || (row.LastName ?? "").toLowerCase() === lowerLast)
      ) {
        matchReasons.push("Same name");
      }
      if (hasName && hasDob && dob === input.dateOfBirth && row.FirstName.toLowerCase() === lowerFirst) {
        matchReasons.push("Same name & DOB");
      }

      return {
        id: row.PatientId,
        patientNumber: row.PatientNumber,
        fullName: formatFullName(row.FirstName, row.LastName),
        phone: row.Phone,
        gender: row.Gender,
        dateOfBirth: dob,
        ageYears: calculateAgeYears(dob),
        archivedAt: row.ArchivedAt ? toIsoString(row.ArchivedAt) : null,
        matchReasons,
      };
    });
  } catch (error) {
    mapPatientSqlError(error);
  }
}

export async function createPatient(rawInput: unknown, actorUserId: string): Promise<PatientRecord> {
  const input = patientCreateSchema.parse(rawInput);

  let transaction: InstanceType<typeof sql.Transaction> | null = null;

  try {
    const pool = await connectSQLServer();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const seqResult = await new sql.Request(transaction).query<{ SeqVal: string }>(`
      SELECT CAST(NEXT VALUE FOR dbo.PatientNumberSeq AS VARCHAR(20)) AS SeqVal;
    `);

    const seqValue = seqResult.recordset[0]?.SeqVal;
    if (!seqValue) {
      throw new AppError("Could not allocate patient number.", "SEQUENCE_ERROR", 500);
    }

    const patientNumber = formatPatientNumber(seqValue);

    const inserted = await new sql.Request(transaction)
      .input("patientNumber", sql.NVarChar(32), patientNumber)
      .input("firstName", sql.NVarChar(100), input.firstName)
      .input("lastName", sql.NVarChar(100), input.lastName)
      .input("dateOfBirth", sql.Date, input.dateOfBirth ? input.dateOfBirth : null)
      .input("gender", sql.NVarChar(10), input.gender)
      .input("phone", sql.NVarChar(32), input.phone)
      .input("email", sql.NVarChar(254), input.email)
      .input("address", sql.NVarChar(500), input.address)
      .input("bloodGroup", sql.NVarChar(10), input.bloodGroup)
      .input("emergencyContact", sql.NVarChar(150), input.emergencyContact)
      .input("allergies", sql.NVarChar(4000), input.allergies)
      .input("notes", sql.NVarChar(sql.MAX), input.notes)
      .query<PatientRow>(`
        INSERT INTO dbo.Patients (
          PatientNumber,
          FirstName,
          LastName,
          DateOfBirth,
          Gender,
          Phone,
          Email,
          Address,
          BloodGroup,
          EmergencyContact,
          Allergies,
          Notes,
          ArchivedAt,
          CreatedAt,
          UpdatedAt
        )
        OUTPUT
          CAST(INSERTED.PatientId AS VARCHAR(20)) AS PatientId,
          INSERTED.PatientNumber,
          INSERTED.FirstName,
          INSERTED.LastName,
          INSERTED.DateOfBirth,
          INSERTED.Gender,
          INSERTED.Phone,
          INSERTED.Email,
          INSERTED.Address,
          INSERTED.BloodGroup,
          INSERTED.EmergencyContact,
          INSERTED.Allergies,
          INSERTED.Notes,
          INSERTED.ArchivedAt,
          INSERTED.CreatedAt,
          INSERTED.UpdatedAt
        VALUES (
          @patientNumber,
          @firstName,
          @lastName,
          @dateOfBirth,
          @gender,
          @phone,
          @email,
          @address,
          @bloodGroup,
          @emergencyContact,
          @allergies,
          @notes,
          NULL,
          SYSDATETIME(),
          SYSDATETIME()
        );
      `);

    const row = inserted.recordset[0];
    if (!row) {
      throw new AppError("Patient record could not be created.", "CREATE_FAILED", 500);
    }

    await writePatientAuditLog(transaction, {
      userId: actorUserId,
      action: "PATIENT_CREATE",
      entityId: row.PatientId,
      reference: row.PatientNumber,
    });

    await transaction.commit();
    transaction = null;

    return mapPatientRow(row);
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve original error.
      }
    }
    mapPatientSqlError(error);
  }
}

export async function getPatientById(id: string): Promise<PatientDetailResponse> {
  assertValidPatientId(id);

  try {
    const pool = await connectSQLServer();

    const patientResult = await pool
      .request()
      .input("patientId", sql.BigInt, id)
      .query<PatientRow>(`
        SELECT TOP (1)
          CAST(PatientId AS VARCHAR(20)) AS PatientId,
          PatientNumber,
          FirstName,
          LastName,
          DateOfBirth,
          Gender,
          Phone,
          Email,
          Address,
          BloodGroup,
          EmergencyContact,
          Allergies,
          Notes,
          ArchivedAt,
          CreatedAt,
          UpdatedAt
        FROM dbo.Patients
        WHERE PatientId = @patientId;
      `);

    const row = patientResult.recordset[0];
    if (!row) {
      throw new AppError("Patient was not found.", "PATIENT_NOT_FOUND", 404);
    }

    const tablesResult = await pool.request().query<{
      HasVisits: number;
      HasConsultations: number;
      HasPrescriptions: number;
      HasInvoices: number;
      HasAuditLogs: number;
    }>(`
      SELECT
        CASE WHEN OBJECT_ID('dbo.Visits', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasVisits,
        CASE WHEN OBJECT_ID('dbo.Consultations', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasConsultations,
        CASE WHEN OBJECT_ID('dbo.Prescriptions', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasPrescriptions,
        CASE WHEN OBJECT_ID('dbo.Invoices', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasInvoices,
        CASE WHEN OBJECT_ID('dbo.AuditLogs', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasAuditLogs;
    `);

    const flags = tablesResult.recordset[0] ?? {
      HasVisits: 0,
      HasConsultations: 0,
      HasPrescriptions: 0,
      HasInvoices: 0,
      HasAuditLogs: 0,
    };

    const timeline: PatientTimelineEvent[] = [];

    let visits: PatientVisitSummary[] = [];
    if (flags.HasVisits === 1) {
      const visitsResult = await pool
        .request()
        .input("patientId", sql.BigInt, id)
        .query<VisitRow>(`
          SELECT TOP (50)
            CAST(VisitId AS VARCHAR(20)) AS VisitId,
            VisitDateKey,
            TokenNumber,
            VisitAt,
            Status,
            Reason
          FROM dbo.Visits
          WHERE PatientId = @patientId
          ORDER BY VisitAt DESC, VisitId DESC;
        `);

      visits = visitsResult.recordset.map((visit) => {
        const visitAt = toIsoString(visit.VisitAt);
        timeline.push({
          id: `visit-${visit.VisitId}`,
          type: "VISIT_CREATED",
          label: `OPD visit (Token #${visit.TokenNumber})`,
          detail: visit.Status,
          occurredAt: visitAt,
        });
        return {
          id: visit.VisitId,
          visitDateKey: toDateOnlyString(visit.VisitDateKey) ?? "",
          tokenNumber: visit.TokenNumber,
          visitAt,
          status: visit.Status,
          reason: visit.Reason,
        };
      });
    }

    let consultations: PatientConsultationSummary[] = [];
    if (flags.HasConsultations === 1) {
      const consultationsResult = await pool
        .request()
        .input("patientId", sql.BigInt, id)
        .query<ConsultationRow>(`
          SELECT TOP (50)
            CAST(ConsultationId AS VARCHAR(20)) AS ConsultationId,
            CAST(VisitId AS VARCHAR(20)) AS VisitId,
            ChiefComplaint,
            Diagnosis,
            CreatedAt
          FROM dbo.Consultations
          WHERE PatientId = @patientId
          ORDER BY CreatedAt DESC, ConsultationId DESC;
        `);

      consultations = consultationsResult.recordset.map((consultation) => {
        const createdAt = toIsoString(consultation.CreatedAt);
        timeline.push({
          id: `consultation-${consultation.ConsultationId}`,
          type: "CONSULTATION_RECORDED",
          label: "Consultation recorded",
          detail: null,
          occurredAt: createdAt,
        });
        return {
          id: consultation.ConsultationId,
          visitId: consultation.VisitId,
          chiefComplaint: consultation.ChiefComplaint,
          diagnosis: consultation.Diagnosis,
          createdAt,
        };
      });
    }

    if (flags.HasAuditLogs === 1) {
      const auditResult = await pool
        .request()
        .input("patientId", sql.BigInt, id)
        .query<AuditLogRow>(`
          SELECT TOP (50)
            CAST(AuditLogId AS VARCHAR(20)) AS AuditLogId,
            Action,
            Reference,
            CreatedAt
          FROM dbo.AuditLogs
          WHERE EntityType = 'Patient'
            AND EntityId = @patientId
          ORDER BY CreatedAt DESC, AuditLogId DESC;
        `);

      for (const entry of auditResult.recordset) {
        const mapped = mapAuditLabel(entry.Action);
        if (!mapped) continue;
        timeline.push({
          id: `audit-${entry.AuditLogId}`,
          type: mapped.type,
          label: mapped.label,
          detail: entry.Reference,
          occurredAt: toIsoString(entry.CreatedAt),
        });
      }
    }

    timeline.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

    return {
      patient: mapPatientRow(row),
      visits,
      consultations,
      timeline,
      historyAvailability: {
        visits: flags.HasVisits === 1,
        consultations: flags.HasConsultations === 1,
        prescriptions: flags.HasPrescriptions === 1,
        invoices: flags.HasInvoices === 1,
        auditLogs: flags.HasAuditLogs === 1,
      },
    };
  } catch (error) {
    mapPatientSqlError(error);
  }
}

export async function updatePatient(
  id: string,
  rawInput: unknown,
  actorUserId: string,
): Promise<PatientRecord> {
  assertValidPatientId(id);
  const input = patientUpdateSchema.parse(rawInput);

  let transaction: InstanceType<typeof sql.Transaction> | null = null;

  try {
    const pool = await connectSQLServer();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const request = new sql.Request(transaction)
      .input("patientId", sql.BigInt, id)
      .input("firstName", sql.NVarChar(100), input.firstName)
      .input("lastName", sql.NVarChar(100), input.lastName)
      .input("dateOfBirth", sql.Date, input.dateOfBirth ? input.dateOfBirth : null)
      .input("gender", sql.NVarChar(10), input.gender)
      .input("phone", sql.NVarChar(32), input.phone)
      .input("email", sql.NVarChar(254), input.email)
      .input("address", sql.NVarChar(500), input.address)
      .input("bloodGroup", sql.NVarChar(10), input.bloodGroup)
      .input("emergencyContact", sql.NVarChar(150), input.emergencyContact)
      .input("allergies", sql.NVarChar(4000), input.allergies)
      .input("notes", sql.NVarChar(sql.MAX), input.notes);

    let concurrencyPredicate = "";
    if (input.expectedUpdatedAt) {
      request.input("expectedUpdatedAt", sql.DateTime2, new Date(input.expectedUpdatedAt));
      concurrencyPredicate = "AND UpdatedAt = @expectedUpdatedAt";
    }

    const updated = await request.query<PatientRow>(`
      UPDATE dbo.Patients
      SET
        FirstName = @firstName,
        LastName = @lastName,
        DateOfBirth = @dateOfBirth,
        Gender = @gender,
        Phone = @phone,
        Email = @email,
        Address = @address,
        BloodGroup = @bloodGroup,
        EmergencyContact = @emergencyContact,
        Allergies = @allergies,
        Notes = @notes,
        UpdatedAt = SYSDATETIME()
      OUTPUT
        CAST(INSERTED.PatientId AS VARCHAR(20)) AS PatientId,
        INSERTED.PatientNumber,
        INSERTED.FirstName,
        INSERTED.LastName,
        INSERTED.DateOfBirth,
        INSERTED.Gender,
        INSERTED.Phone,
        INSERTED.Email,
        INSERTED.Address,
        INSERTED.BloodGroup,
        INSERTED.EmergencyContact,
        INSERTED.Allergies,
        INSERTED.Notes,
        INSERTED.ArchivedAt,
        INSERTED.CreatedAt,
        INSERTED.UpdatedAt
      WHERE PatientId = @patientId
        ${concurrencyPredicate};
    `);

    const row = updated.recordset[0];
    if (!row) {
      if (input.expectedUpdatedAt) {
        const exists = await new sql.Request(transaction)
          .input("patientId", sql.BigInt, id)
          .query<{ Found: number }>(`SELECT 1 AS Found FROM dbo.Patients WHERE PatientId = @patientId;`);
        if (exists.recordset.length > 0) {
          throw new AppError(
            "This patient record was updated by another session. Refresh the record before saving your changes.",
            "CONCURRENT_MODIFICATION",
            409,
          );
        }
      }
      throw new AppError("Patient was not found.", "PATIENT_NOT_FOUND", 404);
    }

    await writePatientAuditLog(transaction, {
      userId: actorUserId,
      action: "PATIENT_UPDATE",
      entityId: row.PatientId,
      reference: row.PatientNumber,
    });

    await transaction.commit();
    transaction = null;

    return mapPatientRow(row);
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve original error.
      }
    }
    mapPatientSqlError(error);
  }
}

export async function archivePatient(id: string, actorUserId: string): Promise<PatientRecord> {
  assertValidPatientId(id);

  let transaction: InstanceType<typeof sql.Transaction> | null = null;

  try {
    const pool = await connectSQLServer();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const updated = await new sql.Request(transaction)
      .input("patientId", sql.BigInt, id)
      .query<PatientRow>(`
        UPDATE dbo.Patients
        SET
          ArchivedAt = SYSDATETIME(),
          UpdatedAt = SYSDATETIME()
        OUTPUT
          CAST(INSERTED.PatientId AS VARCHAR(20)) AS PatientId,
          INSERTED.PatientNumber,
          INSERTED.FirstName,
          INSERTED.LastName,
          INSERTED.DateOfBirth,
          INSERTED.Gender,
          INSERTED.Phone,
          INSERTED.Email,
          INSERTED.Address,
          INSERTED.BloodGroup,
          INSERTED.EmergencyContact,
          INSERTED.Allergies,
          INSERTED.Notes,
          INSERTED.ArchivedAt,
          INSERTED.CreatedAt,
          INSERTED.UpdatedAt
        WHERE PatientId = @patientId
          AND ArchivedAt IS NULL;
      `);

    const row = updated.recordset[0];
    if (!row) {
      const exists = await new sql.Request(transaction)
        .input("patientId", sql.BigInt, id)
        .query<{ Found: number }>(`SELECT 1 AS Found FROM dbo.Patients WHERE PatientId = @patientId;`);
      if (exists.recordset.length > 0) {
        throw new AppError("This patient record is already archived.", "ALREADY_ARCHIVED", 409);
      }
      throw new AppError("Patient was not found.", "PATIENT_NOT_FOUND", 404);
    }

    await writePatientAuditLog(transaction, {
      userId: actorUserId,
      action: "PATIENT_ARCHIVE",
      entityId: row.PatientId,
      reference: row.PatientNumber,
    });

    await transaction.commit();
    transaction = null;

    return mapPatientRow(row);
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve original error.
      }
    }
    mapPatientSqlError(error);
  }
}

export async function restorePatient(id: string, actorUserId: string): Promise<PatientRecord> {
  assertValidPatientId(id);

  let transaction: InstanceType<typeof sql.Transaction> | null = null;

  try {
    const pool = await connectSQLServer();
    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);

    const updated = await new sql.Request(transaction)
      .input("patientId", sql.BigInt, id)
      .query<PatientRow>(`
        UPDATE dbo.Patients
        SET
          ArchivedAt = NULL,
          UpdatedAt = SYSDATETIME()
        OUTPUT
          CAST(INSERTED.PatientId AS VARCHAR(20)) AS PatientId,
          INSERTED.PatientNumber,
          INSERTED.FirstName,
          INSERTED.LastName,
          INSERTED.DateOfBirth,
          INSERTED.Gender,
          INSERTED.Phone,
          INSERTED.Email,
          INSERTED.Address,
          INSERTED.BloodGroup,
          INSERTED.EmergencyContact,
          INSERTED.Allergies,
          INSERTED.Notes,
          INSERTED.ArchivedAt,
          INSERTED.CreatedAt,
          INSERTED.UpdatedAt
        WHERE PatientId = @patientId
          AND ArchivedAt IS NOT NULL;
      `);

    const row = updated.recordset[0];
    if (!row) {
      const exists = await new sql.Request(transaction)
        .input("patientId", sql.BigInt, id)
        .query<{ Found: number }>(`SELECT 1 AS Found FROM dbo.Patients WHERE PatientId = @patientId;`);
      if (exists.recordset.length > 0) {
        throw new AppError("This patient record is already active.", "ALREADY_ACTIVE", 409);
      }
      throw new AppError("Patient was not found.", "PATIENT_NOT_FOUND", 404);
    }

    await writePatientAuditLog(transaction, {
      userId: actorUserId,
      action: "PATIENT_RESTORE",
      entityId: row.PatientId,
      reference: row.PatientNumber,
    });

    await transaction.commit();
    transaction = null;

    return mapPatientRow(row);
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve original error.
      }
    }
    mapPatientSqlError(error);
  }
}
