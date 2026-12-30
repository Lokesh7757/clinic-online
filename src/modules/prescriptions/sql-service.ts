import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { CLINIC_TIMEZONE, formatFullName, isValidBigIntId } from "@/modules/patients/schemas";

export const PRESCRIPTION_STATUSES = ["DRAFT", "FINALIZED", "CANCELLED"] as const;
export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];

export const PHARMACY_TYPES = ["IN_HOUSE", "EXTERNAL"] as const;
export type PharmacyType = (typeof PHARMACY_TYPES)[number];

export interface PrescriptionItemRecord {
  id: string;
  medicineId: string | null;
  medicineNameSnapshot: string;
  genericNameSnapshot: string | null;
  strengthSnapshot: string | null;
  dosageFormSnapshot: string | null;
  dosage: string | null;
  frequencyId: string | null;
  frequencySnapshot: string | null;
  duration: string | null;
  routeId: string | null;
  routeSnapshot: string | null;
  foodInstructionId: string | null;
  foodInstructionSnapshot: string | null;
  quantity: number;
  additionalInstructions: string | null;
  pharmacyType: PharmacyType;
  displayOrder: number;
}

export interface PrescriptionSummaryRecord {
  id: string;
  prescriptionNumber: string | null;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  patientAgeYears: number | null;
  patientGender: string;
  visitId: string | null;
  visitDateKey: string | null;
  tokenNumber: number | null;
  consultationId: string | null;
  doctorName: string | null;
  prescriptionDate: string;
  diagnosisSnapshot: string | null;
  status: PrescriptionStatus;
  itemCount: number;
  finalizedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionDetailRecord extends PrescriptionSummaryRecord {
  generalAdvice: string | null;
  followUpDate: string | null;
  additionalInstructions: string | null;
  cancellationReason: string | null;
  items: PrescriptionItemRecord[];
  clinic: {
    clinicName: string;
    doctorName: string;
    registrationNo: string | null;
    address: string | null;
    phone: string | null;
  };
  amendments: Array<{
    id: string;
    reason: string;
    changedByName: string | null;
    changedAt: string;
  }>;
}

const NON_CALCULABLE_FREQ_REGEX = /as needed|sos|prn|as directed|variable|taper/i;

/**
 * Suggests a prescribed quantity only when dosage, frequency, and duration are
 * unambiguous numeric values. Returns null for PRN/SOS/variable/tapering regimens.
 */
export function suggestPrescriptionQuantity(
  dosage: string | null | undefined,
  frequency: string | null | undefined,
  duration: string | null | undefined,
): number | null {
  if (!dosage || !frequency || !duration) return null;
  if (NON_CALCULABLE_FREQ_REGEX.test(frequency) || NON_CALCULABLE_FREQ_REGEX.test(dosage)) {
    return null;
  }

  const doseMatch = dosage.trim().match(/^(\d+(?:\.\d+)?)\s*(?:tab|tablet|cap|capsule)/i);
  if (!doseMatch) return null;
  const dosePerTake = Number(doseMatch[1]);
  if (!Number.isFinite(dosePerTake) || dosePerTake <= 0) return null;

  let perDay: number | null = null;
  if (/once daily|\bod\b/i.test(frequency)) perDay = 1;
  else if (/twice daily|\bbd\b|every 12/i.test(frequency)) perDay = 2;
  else if (/three times|\btds\b|every 8/i.test(frequency)) perDay = 3;
  else if (/four times|\bqid\b|every 6/i.test(frequency)) perDay = 4;
  else if (/bedtime|\bhs\b/i.test(frequency)) perDay = 1;
  if (perDay === null) return null;

  const daysMatch = duration.trim().match(/^(\d+)\s*(?:d|day|days)?$/i);
  if (!daysMatch) return null;
  const days = Number(daysMatch[1]);
  if (!Number.isFinite(days) || days <= 0 || days > 365) return null;

  return Math.ceil(dosePerTake * perDay * days);
}

function nullableTrim(max: number) {
  return z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null));
}

export const prescriptionItemInputSchema = z.object({
  medicineId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && isValidBigIntId(v) ? v : null)),
  medicineNameSnapshot: z.string().trim().min(1, "Medicine name is required.").max(200),
  genericNameSnapshot: nullableTrim(180),
  strengthSnapshot: nullableTrim(60),
  dosageFormSnapshot: nullableTrim(60),
  dosage: nullableTrim(100),
  frequencyId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && isValidBigIntId(v) ? v : null)),
  frequencySnapshot: nullableTrim(120),
  duration: nullableTrim(100),
  routeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && isValidBigIntId(v) ? v : null)),
  routeSnapshot: nullableTrim(120),
  foodInstructionId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && isValidBigIntId(v) ? v : null)),
  foodInstructionSnapshot: nullableTrim(120),
  quantity: z.coerce.number().int("Quantity must be a whole number.").min(1).max(10000),
  additionalInstructions: nullableTrim(500),
  pharmacyType: z.enum(PHARMACY_TYPES).default("IN_HOUSE"),
  displayOrder: z.coerce.number().int().min(0).max(500).default(0),
});

export const savePrescriptionSchema = z.object({
  visitId: z.string().refine(isValidBigIntId, "Select a valid OPD visit."),
  diagnosisSnapshot: nullableTrim(4000),
  generalAdvice: nullableTrim(4000),
  followUpDate: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null)),
  additionalInstructions: nullableTrim(4000),
  items: z.array(prescriptionItemInputSchema).max(50).default([]),
});

export const cancelPrescriptionSchema = z.object({
  reason: z.string().trim().min(3, "Cancellation reason is required.").max(500),
});

export const amendPrescriptionSchema = z.object({
  reason: z.string().trim().min(5, "Amendment reason is required.").max(500),
  diagnosisSnapshot: nullableTrim(4000),
  generalAdvice: nullableTrim(4000),
  additionalInstructions: nullableTrim(4000),
});

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return value.toISOString();
}

function toDateOnly(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1]! : value;
  }
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, "0");
  const d = String(value.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function computeAgeYears(dob: Date | string | null | undefined): number | null {
  if (!dob) return null;
  const parts = toDateOnly(dob).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [by, bm, bd] = parts as [number, number, number];
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [cy, cm, cd] = todayStr.split("-").map(Number) as [number, number, number];
  let age = cy - by;
  if (cm < bm || (cm === bm && cd < bd)) age -= 1;
  return age >= 0 ? age : null;
}

function handleRxSqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const err = error as { number?: number; message?: string };
  if (err?.number === 208 || err?.number === 207) {
    throw new AppError(
      "Prescription tables or columns are not installed yet. Run database/migrations/007_prescription_management.sql on ClinicManagement.",
      "PRESCRIPTION_SCHEMA_MISSING",
      503,
    );
  }
  throw error;
}

export async function listPrescriptions(options: {
  search?: string;
  status?: string;
  date?: string;
}): Promise<PrescriptionSummaryRecord[]> {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    const conditions: string[] = [];

    const search = (options.search ?? "").trim().slice(0, 100);
    if (search) {
      req.input("search", sql.NVarChar(120), `%${search}%`);
      conditions.push(`(
        rx.PrescriptionNumber LIKE @search
        OR p.PatientNumber LIKE @search
        OR p.FirstName LIKE @search
        OR p.LastName LIKE @search
        OR CONCAT(p.FirstName, N' ', COALESCE(p.LastName, N'')) LIKE @search
        OR p.Phone LIKE @search
      )`);
    }

    if (options.status && (PRESCRIPTION_STATUSES as readonly string[]).includes(options.status)) {
      req.input("status", sql.NVarChar(20), options.status);
      conditions.push("rx.Status = @status");
    }

    if (options.date && /^\d{4}-\d{2}-\d{2}$/.test(options.date)) {
      req.input("rxDate", sql.Date, options.date);
      conditions.push("rx.PrescriptionDate = @rxDate");
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const res = await req.query<{
      PrescriptionId: string;
      PrescriptionNumber: string | null;
      PatientId: string;
      PatientNumber: string;
      FirstName: string;
      LastName: string | null;
      Phone: string | null;
      DateOfBirth: Date | string | null;
      Gender: string;
      VisitId: string | null;
      VisitDateKey: Date | string | null;
      TokenNumber: number | null;
      ConsultationId: string | null;
      DoctorName: string | null;
      PrescriptionDate: Date | string;
      DiagnosisSnapshot: string | null;
      Status: PrescriptionStatus;
      ItemCount: number;
      FinalizedAt: Date | string | null;
      CancelledAt: Date | string | null;
      CreatedAt: Date | string;
      UpdatedAt: Date | string;
    }>(`
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), rx.PrescriptionId) AS PrescriptionId,
        rx.PrescriptionNumber,
        CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.Phone,
        p.DateOfBirth,
        p.Gender,
        CONVERT(NVARCHAR(32), rx.VisitId) AS VisitId,
        v.VisitDateKey,
        v.TokenNumber,
        CONVERT(NVARCHAR(32), rx.ConsultationId) AS ConsultationId,
        u.Name AS DoctorName,
        rx.PrescriptionDate,
        rx.DiagnosisSnapshot,
        rx.Status,
        (SELECT COUNT(1) FROM dbo.PrescriptionItems ri WHERE ri.PrescriptionId = rx.PrescriptionId) AS ItemCount,
        rx.FinalizedAt,
        rx.CancelledAt,
        rx.CreatedAt,
        rx.UpdatedAt
      FROM dbo.Prescriptions rx
      INNER JOIN dbo.Patients p ON p.PatientId = rx.PatientId
      LEFT JOIN dbo.Visits v ON v.VisitId = rx.VisitId
      LEFT JOIN dbo.Users u ON u.UserId = rx.DoctorId
      ${where}
      ORDER BY rx.CreatedAt DESC, rx.PrescriptionId DESC;
    `);

    return res.recordset.map((r) => ({
      id: String(r.PrescriptionId),
      prescriptionNumber: r.PrescriptionNumber,
      patientId: String(r.PatientId),
      patientNumber: r.PatientNumber,
      patientName: formatFullName(r.FirstName, r.LastName),
      patientPhone: r.Phone,
      patientAgeYears: computeAgeYears(r.DateOfBirth),
      patientGender: r.Gender,
      visitId: r.VisitId ? String(r.VisitId) : null,
      visitDateKey: r.VisitDateKey ? toDateOnly(r.VisitDateKey) : null,
      tokenNumber: r.TokenNumber ?? null,
      consultationId: r.ConsultationId ? String(r.ConsultationId) : null,
      doctorName: r.DoctorName,
      prescriptionDate: toDateOnly(r.PrescriptionDate),
      diagnosisSnapshot: r.DiagnosisSnapshot,
      status: r.Status ?? "DRAFT",
      itemCount: Number(r.ItemCount ?? 0),
      finalizedAt: r.FinalizedAt ? toIso(r.FinalizedAt) : null,
      cancelledAt: r.CancelledAt ? toIso(r.CancelledAt) : null,
      createdAt: toIso(r.CreatedAt),
      updatedAt: toIso(r.UpdatedAt),
    }));
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function getPrescriptionDetail(id: string): Promise<PrescriptionDetailRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid prescription identifier.", "INVALID_ID", 400);
  }

  try {
    const pool = await connectSQLServer();
    const headerRes = await pool
      .request()
      .input("id", sql.BigInt, id)
      .query<{
        PrescriptionId: string;
        PrescriptionNumber: string | null;
        PatientId: string;
        PatientNumber: string;
        FirstName: string;
        LastName: string | null;
        Phone: string | null;
        DateOfBirth: Date | string | null;
        Gender: string;
        VisitId: string | null;
        VisitDateKey: Date | string | null;
        TokenNumber: number | null;
        ConsultationId: string | null;
        DoctorName: string | null;
        PrescriptionDate: Date | string;
        DiagnosisSnapshot: string | null;
        GeneralAdvice: string | null;
        FollowUpDate: Date | string | null;
        AdditionalInstructions: string | null;
        Status: PrescriptionStatus;
        CancellationReason: string | null;
        FinalizedAt: Date | string | null;
        CancelledAt: Date | string | null;
        CreatedAt: Date | string;
        UpdatedAt: Date | string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), rx.PrescriptionId) AS PrescriptionId,
          rx.PrescriptionNumber,
          CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
          p.PatientNumber,
          p.FirstName,
          p.LastName,
          p.Phone,
          p.DateOfBirth,
          p.Gender,
          CONVERT(NVARCHAR(32), rx.VisitId) AS VisitId,
          v.VisitDateKey,
          v.TokenNumber,
          CONVERT(NVARCHAR(32), rx.ConsultationId) AS ConsultationId,
          u.Name AS DoctorName,
          rx.PrescriptionDate,
          rx.DiagnosisSnapshot,
          rx.GeneralAdvice,
          rx.FollowUpDate,
          rx.AdditionalInstructions,
          rx.Status,
          rx.CancellationReason,
          rx.FinalizedAt,
          rx.CancelledAt,
          rx.CreatedAt,
          rx.UpdatedAt
        FROM dbo.Prescriptions rx
        INNER JOIN dbo.Patients p ON p.PatientId = rx.PatientId
        LEFT JOIN dbo.Visits v ON v.VisitId = rx.VisitId
        LEFT JOIN dbo.Users u ON u.UserId = rx.DoctorId
        WHERE rx.PrescriptionId = @id;
      `);

    const r = headerRes.recordset[0];
    if (!r) {
      throw new AppError("Prescription not found.", "NOT_FOUND", 404);
    }

    const itemsRes = await pool
      .request()
      .input("id", sql.BigInt, id)
      .query<{
        PrescriptionItemId: string;
        MedicineId: string | null;
        MedicineNameSnapshot: string;
        GenericNameSnapshot: string | null;
        StrengthSnapshot: string | null;
        DosageFormSnapshot: string | null;
        Dosage: string | null;
        FrequencyId: string | null;
        FrequencySnapshot: string | null;
        Duration: string | null;
        RouteId: string | null;
        RouteSnapshot: string | null;
        FoodInstructionId: string | null;
        FoodInstructionSnapshot: string | null;
        Quantity: number;
        AdditionalInstructions: string | null;
        PharmacyType: PharmacyType;
        DisplayOrder: number;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), PrescriptionItemId) AS PrescriptionItemId,
          CONVERT(NVARCHAR(32), MedicineId) AS MedicineId,
          MedicineNameSnapshot,
          GenericNameSnapshot,
          StrengthSnapshot,
          DosageFormSnapshot,
          Dosage,
          CONVERT(NVARCHAR(32), FrequencyId) AS FrequencyId,
          FrequencySnapshot,
          Duration,
          CONVERT(NVARCHAR(32), RouteId) AS RouteId,
          RouteSnapshot,
          CONVERT(NVARCHAR(32), FoodInstructionId) AS FoodInstructionId,
          FoodInstructionSnapshot,
          Quantity,
          AdditionalInstructions,
          PharmacyType,
          DisplayOrder
        FROM dbo.PrescriptionItems
        WHERE PrescriptionId = @id
        ORDER BY DisplayOrder ASC, PrescriptionItemId ASC;
      `);

    const clinicRes = await pool.request().query<{
      ClinicName: string;
      DoctorName: string;
      RegistrationNo: string | null;
      Address: string | null;
      Phone: string | null;
    }>(`
      SELECT TOP (1) ClinicName, DoctorName, RegistrationNo, Address, Phone
      FROM dbo.ClinicSettings
      ORDER BY ClinicSettingsId ASC;
    `);
    const cs = clinicRes.recordset[0];

    const amendRes = await pool
      .request()
      .input("id", sql.BigInt, id)
      .query<{
        AmendmentId: string;
        AmendmentReason: string;
        ChangedByName: string | null;
        ChangedAt: Date | string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), a.AmendmentId) AS AmendmentId,
          a.AmendmentReason,
          u.Name AS ChangedByName,
          a.ChangedAt
        FROM dbo.PrescriptionAmendments a
        LEFT JOIN dbo.Users u ON u.UserId = a.ChangedByUserId
        WHERE a.PrescriptionId = @id
        ORDER BY a.ChangedAt DESC;
      `);

    return {
      id: String(r.PrescriptionId),
      prescriptionNumber: r.PrescriptionNumber,
      patientId: String(r.PatientId),
      patientNumber: r.PatientNumber,
      patientName: formatFullName(r.FirstName, r.LastName),
      patientPhone: r.Phone,
      patientAgeYears: computeAgeYears(r.DateOfBirth),
      patientGender: r.Gender,
      visitId: r.VisitId ? String(r.VisitId) : null,
      visitDateKey: r.VisitDateKey ? toDateOnly(r.VisitDateKey) : null,
      tokenNumber: r.TokenNumber ?? null,
      consultationId: r.ConsultationId ? String(r.ConsultationId) : null,
      doctorName: r.DoctorName ?? cs?.DoctorName ?? null,
      prescriptionDate: toDateOnly(r.PrescriptionDate),
      diagnosisSnapshot: r.DiagnosisSnapshot,
      generalAdvice: r.GeneralAdvice,
      followUpDate: r.FollowUpDate ? toDateOnly(r.FollowUpDate) : null,
      additionalInstructions: r.AdditionalInstructions,
      status: r.Status ?? "DRAFT",
      cancellationReason: r.CancellationReason,
      itemCount: itemsRes.recordset.length,
      finalizedAt: r.FinalizedAt ? toIso(r.FinalizedAt) : null,
      cancelledAt: r.CancelledAt ? toIso(r.CancelledAt) : null,
      createdAt: toIso(r.CreatedAt),
      updatedAt: toIso(r.UpdatedAt),
      items: itemsRes.recordset.map((item) => ({
        id: String(item.PrescriptionItemId),
        medicineId: item.MedicineId ? String(item.MedicineId) : null,
        medicineNameSnapshot: item.MedicineNameSnapshot,
        genericNameSnapshot: item.GenericNameSnapshot,
        strengthSnapshot: item.StrengthSnapshot,
        dosageFormSnapshot: item.DosageFormSnapshot,
        dosage: item.Dosage,
        frequencyId: item.FrequencyId ? String(item.FrequencyId) : null,
        frequencySnapshot: item.FrequencySnapshot,
        duration: item.Duration,
        routeId: item.RouteId ? String(item.RouteId) : null,
        routeSnapshot: item.RouteSnapshot,
        foodInstructionId: item.FoodInstructionId ? String(item.FoodInstructionId) : null,
        foodInstructionSnapshot: item.FoodInstructionSnapshot,
        quantity: Number(item.Quantity),
        additionalInstructions: item.AdditionalInstructions,
        pharmacyType: item.PharmacyType === "EXTERNAL" ? "EXTERNAL" : "IN_HOUSE",
        displayOrder: Number(item.DisplayOrder ?? 0),
      })),
      clinic: {
        clinicName: cs?.ClinicName ?? "Clinic Desk",
        doctorName: r.DoctorName ?? cs?.DoctorName ?? "",
        registrationNo: cs?.RegistrationNo ?? null,
        address: cs?.Address ?? null,
        phone: cs?.Phone ?? null,
      },
      amendments: amendRes.recordset.map((a) => ({
        id: String(a.AmendmentId),
        reason: a.AmendmentReason,
        changedByName: a.ChangedByName,
        changedAt: toIso(a.ChangedAt),
      })),
    };
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function getPrescriptionContextByVisit(visitId: string) {
  if (!isValidBigIntId(visitId)) {
    throw new AppError("Invalid visit identifier.", "INVALID_VISIT_ID", 400);
  }
  try {
    const pool = await connectSQLServer();
    const visitRes = await pool
      .request()
      .input("visitId", sql.BigInt, visitId)
      .query<{
        VisitId: string;
        VisitDateKey: Date | string;
        TokenNumber: number;
        PatientId: string;
        PatientNumber: string;
        FirstName: string;
        LastName: string | null;
        DateOfBirth: Date | string | null;
        Gender: string;
        Phone: string | null;
        ConsultationId: string | null;
        Diagnosis: string | null;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), v.VisitId) AS VisitId,
          v.VisitDateKey,
          v.TokenNumber,
          CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
          p.PatientNumber,
          p.FirstName,
          p.LastName,
          p.DateOfBirth,
          p.Gender,
          p.Phone,
          CONVERT(NVARCHAR(32), c.ConsultationId) AS ConsultationId,
          c.Diagnosis
        FROM dbo.Visits v
        INNER JOIN dbo.Patients p ON p.PatientId = v.PatientId
        LEFT JOIN dbo.Consultations c ON c.VisitId = v.VisitId
        WHERE v.VisitId = @visitId;
      `);

    const row = visitRes.recordset[0];
    if (!row) {
      throw new AppError("OPD visit not found.", "VISIT_NOT_FOUND", 404);
    }

    const existingRes = await pool
      .request()
      .input("visitId", sql.BigInt, visitId)
      .query<{ PrescriptionId: string; Status: string; PrescriptionNumber: string | null }>(`
        SELECT TOP (1)
          CONVERT(NVARCHAR(32), PrescriptionId) AS PrescriptionId,
          Status,
          PrescriptionNumber
        FROM dbo.Prescriptions
        WHERE VisitId = @visitId AND Status <> 'CANCELLED'
        ORDER BY CreatedAt DESC;
      `);

    return {
      visit: {
        visitId: String(row.VisitId),
        visitDateKey: toDateOnly(row.VisitDateKey),
        tokenNumber: Number(row.TokenNumber),
      },
      patient: {
        patientId: String(row.PatientId),
        patientNumber: row.PatientNumber,
        fullName: formatFullName(row.FirstName, row.LastName),
        ageYears: computeAgeYears(row.DateOfBirth),
        gender: row.Gender,
        phone: row.Phone,
      },
      consultationId: row.ConsultationId ? String(row.ConsultationId) : null,
      diagnosis: row.Diagnosis,
      existingPrescription: existingRes.recordset[0]
        ? {
            id: String(existingRes.recordset[0].PrescriptionId),
            status: existingRes.recordset[0].Status,
            prescriptionNumber: existingRes.recordset[0].PrescriptionNumber,
          }
        : null,
    };
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function createPrescription(
  rawInput: unknown,
  actorUserId?: string,
): Promise<PrescriptionDetailRecord> {
  const input = savePrescriptionSchema.parse(rawInput);
  const doctorIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    let newRxId = "";
    try {
      const ctxRes = await new sql.Request(transaction)
        .input("visitId", sql.BigInt, input.visitId)
        .query<{ PatientId: string; ConsultationId: string | null }>(`
          SELECT
            CONVERT(NVARCHAR(32), v.PatientId) AS PatientId,
            CONVERT(NVARCHAR(32), c.ConsultationId) AS ConsultationId
          FROM dbo.Visits v WITH (UPDLOCK, HOLDLOCK)
          LEFT JOIN dbo.Consultations c ON c.VisitId = v.VisitId
          WHERE v.VisitId = @visitId;
        `);

      const ctx = ctxRes.recordset[0];
      if (!ctx) {
        throw new AppError("OPD visit not found.", "VISIT_NOT_FOUND", 404);
      }

      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(`
        SELECT NEXT VALUE FOR dbo.PrescriptionNumberSeq AS SeqVal;
      `);
      const seqNum = Number(seqRes.recordset[0]?.SeqVal ?? 1);
      const year = new Date().getUTCFullYear();
      const rxNumber = `RX-${year}-${String(seqNum).padStart(5, "0")}`;

      const ins = await new sql.Request(transaction)
        .input("rxNumber", sql.NVarChar(32), rxNumber)
        .input("patientId", sql.BigInt, ctx.PatientId)
        .input("visitId", sql.BigInt, input.visitId)
        .input("consultationId", sql.BigInt, ctx.ConsultationId)
        .input("doctorId", sql.BigInt, doctorIdVal)
        .input("diagnosis", sql.NVarChar(sql.MAX), input.diagnosisSnapshot)
        .input("advice", sql.NVarChar(sql.MAX), input.generalAdvice)
        .input("followUpDate", sql.Date, input.followUpDate)
        .input("additional", sql.NVarChar(sql.MAX), input.additionalInstructions)
        .query<{ Id: string }>(`
          INSERT INTO dbo.Prescriptions (
            PrescriptionNumber, PatientId, VisitId, ConsultationId, DoctorId,
            PrescriptionDate, DiagnosisSnapshot, GeneralAdvice, FollowUpDate,
            AdditionalInstructions, Status
          )
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.PrescriptionId) AS Id
          VALUES (
            @rxNumber, @patientId, @visitId, @consultationId, @doctorId,
            CONVERT(DATE, SYSUTCDATETIME()), @diagnosis, @advice, @followUpDate,
            @additional, 'DRAFT'
          );
        `);

      newRxId = String(ins.recordset[0]!.Id);

      for (let i = 0; i < input.items.length; i += 1) {
        const item = input.items[i]!;
        await new sql.Request(transaction)
          .input("rxId", sql.BigInt, newRxId)
          .input("medicineId", sql.BigInt, item.medicineId)
          .input("name", sql.NVarChar(200), item.medicineNameSnapshot)
          .input("generic", sql.NVarChar(180), item.genericNameSnapshot)
          .input("strength", sql.NVarChar(60), item.strengthSnapshot)
          .input("form", sql.NVarChar(60), item.dosageFormSnapshot)
          .input("dosage", sql.NVarChar(100), item.dosage)
          .input("freqId", sql.BigInt, item.frequencyId)
          .input("freqSnap", sql.NVarChar(120), item.frequencySnapshot)
          .input("duration", sql.NVarChar(100), item.duration)
          .input("routeId", sql.BigInt, item.routeId)
          .input("routeSnap", sql.NVarChar(120), item.routeSnapshot)
          .input("foodId", sql.BigInt, item.foodInstructionId)
          .input("foodSnap", sql.NVarChar(120), item.foodInstructionSnapshot)
          .input("qty", sql.Int, item.quantity)
          .input("additional", sql.NVarChar(500), item.additionalInstructions)
          .input("pharmacyType", sql.NVarChar(20), item.pharmacyType)
          .input("isExternal", sql.Bit, item.pharmacyType === "EXTERNAL" ? 1 : 0)
          .input("order", sql.Int, i)
          .query(`
            INSERT INTO dbo.PrescriptionItems (
              PrescriptionId, MedicineId, MedicineNameSnapshot, GenericNameSnapshot,
              StrengthSnapshot, DosageFormSnapshot, Dosage, FrequencyId, FrequencySnapshot,
              Frequency, Duration, RouteId, RouteSnapshot, FoodInstructionId,
              FoodInstructionSnapshot, Quantity, Instructions, AdditionalInstructions,
              PharmacyType, IsExternal, DisplayOrder
            )
            VALUES (
              @rxId, @medicineId, @name, @generic,
              @strength, @form, @dosage, @freqId, @freqSnap,
              @freqSnap, @duration, @routeId, @routeSnap, @foodId,
              @foodSnap, @qty, @additional, @additional,
              @pharmacyType, @isExternal, @order
            );
          `);
      }

      await transaction.commit();
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }

    return getPrescriptionDetail(newRxId);
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function updatePrescriptionDraft(
  id: string,
  rawInput: unknown,
): Promise<PrescriptionDetailRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid prescription identifier.", "INVALID_ID", 400);
  }
  const input = savePrescriptionSchema.parse(rawInput);

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const checkRes = await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .query<{ Status: string }>(`
          SELECT Status FROM dbo.Prescriptions WITH (UPDLOCK, HOLDLOCK)
          WHERE PrescriptionId = @id;
        `);
      const current = checkRes.recordset[0];
      if (!current) throw new AppError("Prescription not found.", "NOT_FOUND", 404);
      if (current.Status !== "DRAFT") {
        throw new AppError(
          "Only draft prescriptions can be edited directly. Use an audited amendment for finalized prescriptions.",
          "PRESCRIPTION_LOCKED",
          409,
        );
      }

      await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .input("diagnosis", sql.NVarChar(sql.MAX), input.diagnosisSnapshot)
        .input("advice", sql.NVarChar(sql.MAX), input.generalAdvice)
        .input("followUpDate", sql.Date, input.followUpDate)
        .input("additional", sql.NVarChar(sql.MAX), input.additionalInstructions)
        .query(`
          UPDATE dbo.Prescriptions
          SET DiagnosisSnapshot = @diagnosis,
              GeneralAdvice = @advice,
              FollowUpDate = @followUpDate,
              AdditionalInstructions = @additional,
              UpdatedAt = SYSUTCDATETIME()
          WHERE PrescriptionId = @id;
        `);

      await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .query("DELETE FROM dbo.PrescriptionItems WHERE PrescriptionId = @id;");

      for (let i = 0; i < input.items.length; i += 1) {
        const item = input.items[i]!;
        await new sql.Request(transaction)
          .input("rxId", sql.BigInt, id)
          .input("medicineId", sql.BigInt, item.medicineId)
          .input("name", sql.NVarChar(200), item.medicineNameSnapshot)
          .input("generic", sql.NVarChar(180), item.genericNameSnapshot)
          .input("strength", sql.NVarChar(60), item.strengthSnapshot)
          .input("form", sql.NVarChar(60), item.dosageFormSnapshot)
          .input("dosage", sql.NVarChar(100), item.dosage)
          .input("freqId", sql.BigInt, item.frequencyId)
          .input("freqSnap", sql.NVarChar(120), item.frequencySnapshot)
          .input("duration", sql.NVarChar(100), item.duration)
          .input("routeId", sql.BigInt, item.routeId)
          .input("routeSnap", sql.NVarChar(120), item.routeSnapshot)
          .input("foodId", sql.BigInt, item.foodInstructionId)
          .input("foodSnap", sql.NVarChar(120), item.foodInstructionSnapshot)
          .input("qty", sql.Int, item.quantity)
          .input("additional", sql.NVarChar(500), item.additionalInstructions)
          .input("pharmacyType", sql.NVarChar(20), item.pharmacyType)
          .input("isExternal", sql.Bit, item.pharmacyType === "EXTERNAL" ? 1 : 0)
          .input("order", sql.Int, i)
          .query(`
            INSERT INTO dbo.PrescriptionItems (
              PrescriptionId, MedicineId, MedicineNameSnapshot, GenericNameSnapshot,
              StrengthSnapshot, DosageFormSnapshot, Dosage, FrequencyId, FrequencySnapshot,
              Frequency, Duration, RouteId, RouteSnapshot, FoodInstructionId,
              FoodInstructionSnapshot, Quantity, Instructions, AdditionalInstructions,
              PharmacyType, IsExternal, DisplayOrder
            )
            VALUES (
              @rxId, @medicineId, @name, @generic,
              @strength, @form, @dosage, @freqId, @freqSnap,
              @freqSnap, @duration, @routeId, @routeSnap, @foodId,
              @foodSnap, @qty, @additional, @additional,
              @pharmacyType, @isExternal, @order
            );
          `);
      }

      await transaction.commit();
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }

    return getPrescriptionDetail(id);
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function finalizePrescription(
  id: string,
  actorUserId?: string,
): Promise<PrescriptionDetailRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid prescription identifier.", "INVALID_ID", 400);
  }
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const checkRes = await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .query<{ Status: string; ItemCount: number }>(`
          SELECT
            rx.Status,
            (SELECT COUNT(1) FROM dbo.PrescriptionItems ri WHERE ri.PrescriptionId = rx.PrescriptionId) AS ItemCount
          FROM dbo.Prescriptions rx WITH (UPDLOCK, HOLDLOCK)
          WHERE rx.PrescriptionId = @id;
        `);
      const current = checkRes.recordset[0];
      if (!current) throw new AppError("Prescription not found.", "NOT_FOUND", 404);
      if (current.Status !== "DRAFT") {
        throw new AppError("Only draft prescriptions can be finalized.", "INVALID_STATUS", 409);
      }
      if (Number(current.ItemCount) < 1) {
        throw new AppError("Add at least one medicine before finalizing.", "EMPTY_PRESCRIPTION", 400);
      }

      await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          UPDATE dbo.Prescriptions
          SET Status = 'FINALIZED',
              FinalizedAt = SYSUTCDATETIME(),
              FinalizedByUserId = @userId,
              UpdatedAt = SYSUTCDATETIME()
          WHERE PrescriptionId = @id;
        `);

      await transaction.commit();
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }

    return getPrescriptionDetail(id);
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function cancelPrescription(
  id: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<PrescriptionDetailRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid prescription identifier.", "INVALID_ID", 400);
  }
  const { reason } = cancelPrescriptionSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("id", sql.BigInt, id)
      .input("reason", sql.NVarChar(500), reason)
      .input("userId", sql.BigInt, userIdVal)
      .query(`
        UPDATE dbo.Prescriptions
        SET Status = 'CANCELLED',
            CancellationReason = @reason,
            CancelledByUserId = @userId,
            CancelledAt = SYSUTCDATETIME(),
            UpdatedAt = SYSUTCDATETIME()
        WHERE PrescriptionId = @id AND Status <> 'CANCELLED';
      `);

    if ((res.rowsAffected[0] ?? 0) === 0) {
      throw new AppError("Prescription not found or already cancelled.", "INVALID_STATUS", 409);
    }

    return getPrescriptionDetail(id);
  } catch (error) {
    handleRxSqlError(error);
  }
}

export async function amendPrescription(
  id: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<PrescriptionDetailRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid prescription identifier.", "INVALID_ID", 400);
  }
  const input = amendPrescriptionSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const res = await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .query<{
          Status: string;
          DiagnosisSnapshot: string | null;
          GeneralAdvice: string | null;
          AdditionalInstructions: string | null;
        }>(`
          SELECT Status, DiagnosisSnapshot, GeneralAdvice, AdditionalInstructions
          FROM dbo.Prescriptions WITH (UPDLOCK, HOLDLOCK)
          WHERE PrescriptionId = @id;
        `);
      const current = res.recordset[0];
      if (!current) throw new AppError("Prescription not found.", "NOT_FOUND", 404);
      if (current.Status !== "FINALIZED") {
        throw new AppError("Only finalized prescriptions require audited amendments.", "INVALID_STATUS", 409);
      }

      const prevJson = JSON.stringify({
        diagnosisSnapshot: current.DiagnosisSnapshot,
        generalAdvice: current.GeneralAdvice,
        additionalInstructions: current.AdditionalInstructions,
      });
      const nextJson = JSON.stringify({
        diagnosisSnapshot: input.diagnosisSnapshot,
        generalAdvice: input.generalAdvice,
        additionalInstructions: input.additionalInstructions,
      });

      await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .input("reason", sql.NVarChar(500), input.reason)
        .input("prev", sql.NVarChar(sql.MAX), prevJson)
        .input("next", sql.NVarChar(sql.MAX), nextJson)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          INSERT INTO dbo.PrescriptionAmendments (PrescriptionId, AmendmentReason, PreviousValues, NewValues, ChangedByUserId)
          VALUES (@id, @reason, @prev, @next, @userId);
        `);

      await new sql.Request(transaction)
        .input("id", sql.BigInt, id)
        .input("diagnosis", sql.NVarChar(sql.MAX), input.diagnosisSnapshot)
        .input("advice", sql.NVarChar(sql.MAX), input.generalAdvice)
        .input("additional", sql.NVarChar(sql.MAX), input.additionalInstructions)
        .query(`
          UPDATE dbo.Prescriptions
          SET DiagnosisSnapshot = @diagnosis,
              GeneralAdvice = @advice,
              AdditionalInstructions = @additional,
              UpdatedAt = SYSUTCDATETIME()
          WHERE PrescriptionId = @id;
        `);

      await transaction.commit();
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }

    return getPrescriptionDetail(id);
  } catch (error) {
    handleRxSqlError(error);
  }
}
