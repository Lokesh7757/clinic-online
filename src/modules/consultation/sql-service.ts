import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { CLINIC_TIMEZONE, formatFullName, isValidBigIntId } from "@/modules/patients/schemas";

export const CONSULTATION_STATUSES = ["DRAFT", "IN_PROGRESS", "FINALIZED"] as const;
export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];

export interface VitalsData {
  systolicMmHg: number | null;
  diastolicMmHg: number | null;
  pulseBpm: number | null;
  temperatureC: number | null;
  oxygenSaturation: number | null;
  respiratoryRate: number | null;
  heightCm: number | null;
  weightKg: number | null;
  bmi: number | null;
}

export interface ConsultationRecord {
  consultationId: string;
  visitId: string;
  patientId: string;
  status: ConsultationStatus;
  chiefComplaint: string | null;
  symptomDuration: string | null;
  historyOfPresentIllness: string | null;
  medicalHistory: string | null;
  examination: string | null;
  provisionalDiagnosis: string | null;
  diagnosis: string | null;
  treatmentAdvice: string | null;
  followUpDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  finalizedAt: string | null;
  correctionCount: number;
  vitals: VitalsData | null;
}

export interface ConsultationAmendmentRecord {
  amendmentId: string;
  reason: string;
  previousDiagnosis: string | null;
  newDiagnosis: string | null;
  previousNotes: string | null;
  newNotes: string | null;
  previousTreatmentAdvice: string | null;
  newTreatmentAdvice: string | null;
  amendedByName: string | null;
  amendedAt: string;
}

export interface ConsultationQueueItem {
  visitId: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  patientGender: string;
  patientAllergies: string | null;
  visitDateKey: string;
  tokenNumber: number;
  visitStatus: string;
  visitReason: string | null;
  consultationId: string | null;
  consultationStatus: ConsultationStatus | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  invoiceStatus: string | null;
}

export interface ConsultationWorkspacePayload {
  extendedSchemaAvailable: boolean;
  visit: {
    visitId: string;
    visitDateKey: string;
    tokenNumber: number;
    status: string;
    reason: string | null;
    visitAt: string;
  };
  patient: {
    patientId: string;
    patientNumber: string;
    fullName: string;
    ageYears: number | null;
    gender: string;
    phone: string | null;
    bloodGroup: string | null;
    allergies: string | null;
    medicalNotes: string | null;
  };
  consultation: ConsultationRecord | null;
  amendments: ConsultationAmendmentRecord[];
  previousConsultations: Array<{
    consultationId: string;
    visitId: string;
    visitDateKey: string;
    tokenNumber: number;
    status: ConsultationStatus;
    chiefComplaint: string | null;
    diagnosis: string | null;
    treatmentAdvice: string | null;
    followUpDate: string | null;
    notes: string | null;
    vitals: VitalsData | null;
    createdAt: string;
  }>;
  linkedInvoice: {
    invoiceId: string;
    invoiceNumber: string;
    totalPaise: number;
    paidPaise: number;
    status: string;
  } | null;
  masters: {
    diseases: Array<{ id: string; name: string; icdCode: string | null }>;
    symptoms: Array<{ id: string; name: string }>;
  };
}

export function calculateBmi(
  heightCm: number | null | undefined,
  weightKg: number | null | undefined,
): { bmi: number | null; category: string | null } {
  if (
    typeof heightCm !== "number" ||
    typeof weightKg !== "number" ||
    !Number.isFinite(heightCm) ||
    !Number.isFinite(weightKg) ||
    heightCm < 20 ||
    heightCm > 280 ||
    weightKg < 0.2 ||
    weightKg > 500
  ) {
    return { bmi: null, category: null };
  }

  const heightMeters = heightCm / 100;
  const raw = weightKg / (heightMeters * heightMeters);
  const bmi = Math.round(raw * 10) / 10;

  let category = "Normal";
  if (bmi < 18.5) category = "Underweight";
  else if (bmi >= 30) category = "Obese";
  else if (bmi >= 25) category = "Overweight";

  return { bmi, category };
}

function nullableTrim(max: number) {
  return z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null));
}

function nullableNumber(min: number, max: number, label: string, integerOnly = false) {
  return z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === null || val === "") return null;
      const n = typeof val === "number" ? val : Number(String(val).trim());
      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a valid number.` });
        return z.NEVER;
      }
      if (integerOnly && !Number.isInteger(n)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a whole number.` });
        return z.NEVER;
      }
      if (n < min || n > max) {
        ctx.addIssue({ code: "custom", message: `${label} must be between ${min} and ${max}.` });
        return z.NEVER;
      }
      return n;
    });
}

export const vitalsInputSchema = z
  .object({
    systolicMmHg: nullableNumber(30, 300, "Systolic BP", true),
    diastolicMmHg: nullableNumber(20, 200, "Diastolic BP", true),
    pulseBpm: nullableNumber(0, 300, "Pulse", true),
    temperatureC: nullableNumber(25, 45, "Temperature (°C)", false),
    oxygenSaturation: nullableNumber(0, 100, "SpO2 (%)", true),
    respiratoryRate: nullableNumber(0, 100, "Respiratory rate", true),
    heightCm: nullableNumber(20, 280, "Height (cm)", false),
    weightKg: nullableNumber(0.2, 500, "Weight (kg)", false),
  })
  .refine(
    (v) =>
      v.systolicMmHg === null ||
      v.diastolicMmHg === null ||
      v.systolicMmHg > v.diastolicMmHg,
    {
      message: "Systolic BP must be greater than Diastolic BP.",
      path: ["systolicMmHg"],
    },
  );

export const saveConsultationSchema = z.object({
  status: z.enum(["DRAFT", "IN_PROGRESS"]).default("DRAFT"),
  chiefComplaint: nullableTrim(4000),
  symptomDuration: nullableTrim(160),
  historyOfPresentIllness: nullableTrim(8000),
  medicalHistory: nullableTrim(8000),
  examination: nullableTrim(8000),
  provisionalDiagnosis: nullableTrim(4000),
  diagnosis: nullableTrim(4000),
  treatmentAdvice: nullableTrim(8000),
  followUpDate: z
    .string()
    .optional()
    .nullable()
    .transform((v, ctx) => {
      if (!v || !v.trim()) return null;
      const trimmed = v.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        ctx.addIssue({ code: "custom", message: "Follow-up date must be YYYY-MM-DD." });
        return z.NEVER;
      }
      return trimmed;
    }),
  notes: nullableTrim(8000),
  vitals: vitalsInputSchema.optional().nullable(),
});

export const amendConsultationSchema = z.object({
  reason: z.string().trim().min(5, "Provide a clear reason for this amendment.").max(500),
  diagnosis: nullableTrim(4000),
  treatmentAdvice: nullableTrim(8000),
  notes: nullableTrim(8000),
});

function toIso(value: Date | string): string {
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return value.toISOString();
}

function toDateOnly(value: Date | string): string {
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
  const dateStr = toDateOnly(dob);
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [birthYear, birthMonth, birthDay] = parts as [number, number, number];
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [curYear, curMonth, curDay] = todayStr.split("-").map(Number) as [number, number, number];
  let age = curYear - birthYear;
  if (curMonth < birthMonth || (curMonth === birthMonth && curDay < birthDay)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

async function detectSchemaFeatures(pool: sql.ConnectionPool): Promise<{
  hasExtendedConsultation: boolean;
  hasAmendmentsTable: boolean;
  hasInvoicesTable: boolean;
  hasDiseasesTable: boolean;
  hasSymptomsTable: boolean;
  hasBloodGroup: boolean;
}> {
  const res = await pool.request().query<{
    HasExtended: number;
    HasAmendments: number;
    HasInvoices: number;
    HasDiseases: number;
    HasSymptoms: number;
    HasBloodGroup: number;
  }>(`
    SELECT
      CASE WHEN COL_LENGTH('dbo.Consultations', 'Status') IS NOT NULL THEN 1 ELSE 0 END AS HasExtended,
      CASE WHEN OBJECT_ID('dbo.ConsultationAmendments', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasAmendments,
      CASE WHEN OBJECT_ID('dbo.Invoices', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasInvoices,
      CASE WHEN OBJECT_ID('dbo.Diseases', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasDiseases,
      CASE WHEN OBJECT_ID('dbo.Symptoms', 'U') IS NOT NULL THEN 1 ELSE 0 END AS HasSymptoms,
      CASE WHEN COL_LENGTH('dbo.Patients', 'BloodGroup') IS NOT NULL THEN 1 ELSE 0 END AS HasBloodGroup;
  `);
  const row = res.recordset[0];
  return {
    hasExtendedConsultation: row?.HasExtended === 1,
    hasAmendmentsTable: row?.HasAmendments === 1,
    hasInvoicesTable: row?.HasInvoices === 1,
    hasDiseasesTable: row?.HasDiseases === 1,
    hasSymptomsTable: row?.HasSymptoms === 1,
    hasBloodGroup: row?.HasBloodGroup === 1,
  };
}

function mapVitalsRow(row: {
  SystolicMmHg?: number | null;
  DiastolicMmHg?: number | null;
  PulseBpm?: number | null;
  TemperatureC?: number | string | null;
  OxygenSaturation?: number | null;
  RespiratoryRate?: number | null;
  HeightCm?: number | string | null;
  WeightKg?: number | string | null;
  Bmi?: number | string | null;
}): VitalsData | null {
  const heightCm = row.HeightCm !== null && row.HeightCm !== undefined ? Number(row.HeightCm) : null;
  const weightKg = row.WeightKg !== null && row.WeightKg !== undefined ? Number(row.WeightKg) : null;
  const bmi =
    row.Bmi !== null && row.Bmi !== undefined
      ? Number(row.Bmi)
      : calculateBmi(heightCm, weightKg).bmi;

  const hasAny =
    row.SystolicMmHg != null ||
    row.DiastolicMmHg != null ||
    row.PulseBpm != null ||
    row.TemperatureC != null ||
    row.OxygenSaturation != null ||
    row.RespiratoryRate != null ||
    heightCm != null ||
    weightKg != null;

  if (!hasAny) return null;

  return {
    systolicMmHg: row.SystolicMmHg ?? null,
    diastolicMmHg: row.DiastolicMmHg ?? null,
    pulseBpm: row.PulseBpm ?? null,
    temperatureC: row.TemperatureC != null ? Number(row.TemperatureC) : null,
    oxygenSaturation: row.OxygenSaturation ?? null,
    respiratoryRate: row.RespiratoryRate ?? null,
    heightCm,
    weightKg,
    bmi,
  };
}

export async function listConsultationVisits(search = "", date = ""): Promise<ConsultationQueueItem[]> {
  const pool = await connectSQLServer();
  const features = await detectSchemaFeatures(pool);
  const req = pool.request();
  const conditions: string[] = [];

  const trimmed = search.trim().slice(0, 100);
  if (trimmed) {
    req.input("search", sql.NVarChar(120), `%${trimmed}%`);
    conditions.push(`(
      p.PatientNumber LIKE @search
      OR p.FirstName LIKE @search
      OR p.LastName LIKE @search
      OR CONCAT(p.FirstName, N' ', COALESCE(p.LastName, N'')) LIKE @search
      OR p.Phone LIKE @search
    )`);
  }

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    req.input("dateKey", sql.Date, date);
    conditions.push("v.VisitDateKey = @dateKey");
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const statusCol = features.hasExtendedConsultation ? "c.Status" : "CASE WHEN c.ConsultationId IS NOT NULL THEN N'DRAFT' ELSE NULL END";
  const invoiceCols = features.hasInvoicesTable
    ? `, CONVERT(NVARCHAR(32), inv.InvoiceId) AS InvoiceId,
       inv.InvoiceNumber,
       CASE
         WHEN inv.InvoiceId IS NULL THEN NULL
         WHEN inv.VoidedAt IS NOT NULL THEN N'VOIDED'
         WHEN inv.TotalPaise = 0 OR inv.PaidPaise >= inv.TotalPaise THEN N'PAID'
         WHEN inv.PaidPaise > 0 THEN N'PARTIAL'
         ELSE N'UNPAID'
       END AS InvoiceStatus`
    : ", NULL AS InvoiceId, NULL AS InvoiceNumber, NULL AS InvoiceStatus";

  const invoiceJoin = features.hasInvoicesTable
    ? `OUTER APPLY (
        SELECT TOP (1) InvoiceId, InvoiceNumber, TotalPaise, PaidPaise, VoidedAt
        FROM dbo.Invoices i
        WHERE i.VisitId = v.VisitId AND i.VoidedAt IS NULL
        ORDER BY i.CreatedAt DESC
      ) inv`
    : "";

  const res = await req.query<{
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
    VisitStatus: string;
    VisitReason: string | null;
    ConsultationId: string | null;
    ConsultationStatus: ConsultationStatus | null;
    InvoiceId: string | null;
    InvoiceNumber: string | null;
    InvoiceStatus: string | null;
  }>(`
    SELECT TOP (100)
      CONVERT(NVARCHAR(32), v.VisitId) AS VisitId,
      CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
      p.PatientNumber,
      p.FirstName,
      p.LastName,
      p.Phone,
      p.Gender,
      p.Allergies,
      v.VisitDateKey,
      v.TokenNumber,
      v.Status AS VisitStatus,
      v.Reason AS VisitReason,
      CONVERT(NVARCHAR(32), c.ConsultationId) AS ConsultationId,
      ${statusCol} AS ConsultationStatus
      ${invoiceCols}
    FROM dbo.Visits v
    INNER JOIN dbo.Patients p ON p.PatientId = v.PatientId
    LEFT JOIN dbo.Consultations c ON c.VisitId = v.VisitId
    ${invoiceJoin}
    ${where}
    ORDER BY v.VisitDateKey DESC, v.TokenNumber ASC;
  `);

  return res.recordset.map((r) => ({
    visitId: String(r.VisitId),
    patientId: String(r.PatientId),
    patientNumber: r.PatientNumber,
    patientName: formatFullName(r.FirstName, r.LastName),
    patientPhone: r.Phone,
    patientGender: r.Gender,
    patientAllergies: r.Allergies,
    visitDateKey: toDateOnly(r.VisitDateKey),
    tokenNumber: Number(r.TokenNumber),
    visitStatus: r.VisitStatus,
    visitReason: r.VisitReason,
    consultationId: r.ConsultationId ? String(r.ConsultationId) : null,
    consultationStatus: r.ConsultationStatus ?? null,
    invoiceId: r.InvoiceId ? String(r.InvoiceId) : null,
    invoiceNumber: r.InvoiceNumber ?? null,
    invoiceStatus: r.InvoiceStatus ?? null,
  }));
}

export async function getConsultationWorkspace(visitId: string): Promise<ConsultationWorkspacePayload> {
  if (!isValidBigIntId(visitId)) {
    throw new AppError("Invalid OPD visit identifier.", "INVALID_VISIT_ID", 400);
  }

  const pool = await connectSQLServer();
  const features = await detectSchemaFeatures(pool);

  const bloodGroupSelect = features.hasBloodGroup ? "p.BloodGroup" : "NULL AS BloodGroup";

  const visitRes = await pool
    .request()
    .input("visitId", sql.BigInt, visitId)
    .query<{
      VisitId: string;
      VisitDateKey: Date | string;
      TokenNumber: number;
      Status: string;
      Reason: string | null;
      VisitAt: Date | string;
      PatientId: string;
      PatientNumber: string;
      FirstName: string;
      LastName: string | null;
      DateOfBirth: Date | string | null;
      Gender: string;
      Phone: string | null;
      BloodGroup: string | null;
      Allergies: string | null;
      MedicalNotes: string | null;
    }>(`
      SELECT
        CONVERT(NVARCHAR(32), v.VisitId) AS VisitId,
        v.VisitDateKey,
        v.TokenNumber,
        v.Status,
        v.Reason,
        v.VisitAt,
        CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.DateOfBirth,
        p.Gender,
        p.Phone,
        ${bloodGroupSelect},
        p.Allergies,
        p.Notes AS MedicalNotes
      FROM dbo.Visits v
      INNER JOIN dbo.Patients p ON p.PatientId = v.PatientId
      WHERE v.VisitId = @visitId;
    `);

  const visitRow = visitRes.recordset[0];
  if (!visitRow) {
    throw new AppError("OPD visit not found.", "VISIT_NOT_FOUND", 404);
  }

  const extCols = features.hasExtendedConsultation
    ? `c.Status,
       c.SymptomDuration,
       c.HistoryOfPresentIllness,
       c.MedicalHistory,
       c.ProvisionalDiagnosis,
       c.TreatmentAdvice,
       c.FollowUpDate,
       c.FinalizedAt,
       c.CorrectionCount,`
    : `N'DRAFT' AS Status,
       NULL AS SymptomDuration,
       NULL AS HistoryOfPresentIllness,
       NULL AS MedicalHistory,
       NULL AS ProvisionalDiagnosis,
       NULL AS TreatmentAdvice,
       NULL AS FollowUpDate,
       NULL AS FinalizedAt,
       0 AS CorrectionCount,`;

  const bmiCol = features.hasExtendedConsultation ? "vt.Bmi" : "NULL AS Bmi";

  const currentRes = await pool
    .request()
    .input("visitId", sql.BigInt, visitId)
    .query<{
      ConsultationId: string;
      VisitId: string;
      PatientId: string;
      Status: ConsultationStatus;
      ChiefComplaint: string | null;
      SymptomDuration: string | null;
      HistoryOfPresentIllness: string | null;
      MedicalHistory: string | null;
      Examination: string | null;
      ProvisionalDiagnosis: string | null;
      Diagnosis: string | null;
      TreatmentAdvice: string | null;
      FollowUpDate: Date | string | null;
      Notes: string | null;
      CreatedAt: Date | string;
      UpdatedAt: Date | string;
      FinalizedAt: Date | string | null;
      CorrectionCount: number;
      SystolicMmHg: number | null;
      DiastolicMmHg: number | null;
      PulseBpm: number | null;
      TemperatureC: number | string | null;
      OxygenSaturation: number | null;
      RespiratoryRate: number | null;
      HeightCm: number | string | null;
      WeightKg: number | string | null;
      Bmi: number | string | null;
    }>(`
      SELECT
        CONVERT(NVARCHAR(32), c.ConsultationId) AS ConsultationId,
        CONVERT(NVARCHAR(32), c.VisitId) AS VisitId,
        CONVERT(NVARCHAR(32), c.PatientId) AS PatientId,
        ${extCols}
        c.ChiefComplaint,
        c.Examination,
        c.Diagnosis,
        c.Notes,
        c.CreatedAt,
        c.UpdatedAt,
        vt.SystolicMmHg,
        vt.DiastolicMmHg,
        vt.PulseBpm,
        vt.TemperatureC,
        vt.OxygenSaturation,
        vt.RespiratoryRate,
        vt.HeightCm,
        vt.WeightKg,
        ${bmiCol}
      FROM dbo.Consultations c
      LEFT JOIN dbo.Vitals vt ON vt.ConsultationId = c.ConsultationId
      WHERE c.VisitId = @visitId;
    `);

  const cur = currentRes.recordset[0];
  const consultation: ConsultationRecord | null = cur
    ? {
        consultationId: String(cur.ConsultationId),
        visitId: String(cur.VisitId),
        patientId: String(cur.PatientId),
        status: cur.Status ?? "DRAFT",
        chiefComplaint: cur.ChiefComplaint,
        symptomDuration: cur.SymptomDuration,
        historyOfPresentIllness: cur.HistoryOfPresentIllness,
        medicalHistory: cur.MedicalHistory,
        examination: cur.Examination,
        provisionalDiagnosis: cur.ProvisionalDiagnosis,
        diagnosis: cur.Diagnosis,
        treatmentAdvice: cur.TreatmentAdvice,
        followUpDate: cur.FollowUpDate ? toDateOnly(cur.FollowUpDate) : null,
        notes: cur.Notes,
        createdAt: toIso(cur.CreatedAt),
        updatedAt: toIso(cur.UpdatedAt),
        finalizedAt: cur.FinalizedAt ? toIso(cur.FinalizedAt) : null,
        correctionCount: Number(cur.CorrectionCount ?? 0),
        vitals: mapVitalsRow(cur),
      }
    : null;

  let amendments: ConsultationAmendmentRecord[] = [];
  if (cur && features.hasAmendmentsTable) {
    const amendRes = await pool
      .request()
      .input("consultationId", sql.BigInt, cur.ConsultationId)
      .query<{
        AmendmentId: string;
        Reason: string;
        PreviousDiagnosis: string | null;
        NewDiagnosis: string | null;
        PreviousNotes: string | null;
        NewNotes: string | null;
        PreviousTreatmentAdvice: string | null;
        NewTreatmentAdvice: string | null;
        AmendedByName: string | null;
        AmendedAt: Date | string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), a.AmendmentId) AS AmendmentId,
          a.Reason,
          a.PreviousDiagnosis,
          a.NewDiagnosis,
          a.PreviousNotes,
          a.NewNotes,
          a.PreviousTreatmentAdvice,
          a.NewTreatmentAdvice,
          u.Name AS AmendedByName,
          a.AmendedAt
        FROM dbo.ConsultationAmendments a
        LEFT JOIN dbo.Users u ON u.UserId = a.AmendedByUserId
        WHERE a.ConsultationId = @consultationId
        ORDER BY a.AmendedAt DESC;
      `);
    amendments = amendRes.recordset.map((a) => ({
      amendmentId: String(a.AmendmentId),
      reason: a.Reason,
      previousDiagnosis: a.PreviousDiagnosis,
      newDiagnosis: a.NewDiagnosis,
      previousNotes: a.PreviousNotes,
      newNotes: a.NewNotes,
      previousTreatmentAdvice: a.PreviousTreatmentAdvice,
      newTreatmentAdvice: a.NewTreatmentAdvice,
      amendedByName: a.AmendedByName,
      amendedAt: toIso(a.AmendedAt),
    }));
  }

  const prevRes = await pool
    .request()
    .input("patientId", sql.BigInt, visitRow.PatientId)
    .input("visitId", sql.BigInt, visitId)
    .query<{
      ConsultationId: string;
      VisitId: string;
      VisitDateKey: Date | string;
      TokenNumber: number;
      Status: ConsultationStatus;
      ChiefComplaint: string | null;
      Diagnosis: string | null;
      TreatmentAdvice: string | null;
      FollowUpDate: Date | string | null;
      Notes: string | null;
      CreatedAt: Date | string;
      SystolicMmHg: number | null;
      DiastolicMmHg: number | null;
      PulseBpm: number | null;
      TemperatureC: number | string | null;
      OxygenSaturation: number | null;
      RespiratoryRate: number | null;
      HeightCm: number | string | null;
      WeightKg: number | string | null;
      Bmi: number | string | null;
    }>(`
      SELECT TOP (10)
        CONVERT(NVARCHAR(32), c.ConsultationId) AS ConsultationId,
        CONVERT(NVARCHAR(32), c.VisitId) AS VisitId,
        v.VisitDateKey,
        v.TokenNumber,
        ${features.hasExtendedConsultation ? "c.Status," : "N'DRAFT' AS Status,"}
        c.ChiefComplaint,
        c.Diagnosis,
        ${features.hasExtendedConsultation ? "c.TreatmentAdvice, c.FollowUpDate," : "NULL AS TreatmentAdvice, NULL AS FollowUpDate,"}
        c.Notes,
        c.CreatedAt,
        vt.SystolicMmHg,
        vt.DiastolicMmHg,
        vt.PulseBpm,
        vt.TemperatureC,
        vt.OxygenSaturation,
        vt.RespiratoryRate,
        vt.HeightCm,
        vt.WeightKg,
        ${bmiCol}
      FROM dbo.Consultations c
      INNER JOIN dbo.Visits v ON v.VisitId = c.VisitId
      LEFT JOIN dbo.Vitals vt ON vt.ConsultationId = c.ConsultationId
      WHERE c.PatientId = @patientId
        AND c.VisitId <> @visitId
      ORDER BY c.CreatedAt DESC;
    `);

  let linkedInvoice: ConsultationWorkspacePayload["linkedInvoice"] = null;
  if (features.hasInvoicesTable) {
    const invRes = await pool
      .request()
      .input("visitId", sql.BigInt, visitId)
      .query<{
        InvoiceId: string;
        InvoiceNumber: string;
        TotalPaise: string | number;
        PaidPaise: string | number;
        VoidedAt: Date | string | null;
      }>(`
        SELECT TOP (1)
          CONVERT(NVARCHAR(32), InvoiceId) AS InvoiceId,
          InvoiceNumber,
          TotalPaise,
          PaidPaise,
          VoidedAt
        FROM dbo.Invoices
        WHERE VisitId = @visitId AND VoidedAt IS NULL
        ORDER BY CreatedAt DESC;
      `);
    const inv = invRes.recordset[0];
    if (inv) {
      const total = Number(inv.TotalPaise);
      const paid = Number(inv.PaidPaise);
      linkedInvoice = {
        invoiceId: String(inv.InvoiceId),
        invoiceNumber: inv.InvoiceNumber,
        totalPaise: total,
        paidPaise: paid,
        status: inv.VoidedAt ? "VOIDED" : total === 0 || paid >= total ? "PAID" : paid > 0 ? "PARTIAL" : "UNPAID",
      };
    }
  }

  let diseases: Array<{ id: string; name: string; icdCode: string | null }> = [];
  if (features.hasDiseasesTable) {
    const dRes = await pool.request().query<{ DiseaseId: string; Name: string; IcdCode: string | null }>(`
      SELECT TOP (50) CONVERT(NVARCHAR(32), DiseaseId) AS DiseaseId, Name, IcdCode
      FROM dbo.Diseases WHERE Active = 1 ORDER BY Name ASC;
    `);
    diseases = dRes.recordset.map((d) => ({ id: String(d.DiseaseId), name: d.Name, icdCode: d.IcdCode }));
  }

  let symptoms: Array<{ id: string; name: string }> = [];
  if (features.hasSymptomsTable) {
    const sRes = await pool.request().query<{ SymptomId: string; Name: string }>(`
      SELECT TOP (50) CONVERT(NVARCHAR(32), SymptomId) AS SymptomId, Name
      FROM dbo.Symptoms WHERE Active = 1 ORDER BY Name ASC;
    `);
    symptoms = sRes.recordset.map((s) => ({ id: String(s.SymptomId), name: s.Name }));
  }

  return {
    extendedSchemaAvailable: features.hasExtendedConsultation,
    visit: {
      visitId: String(visitRow.VisitId),
      visitDateKey: toDateOnly(visitRow.VisitDateKey),
      tokenNumber: Number(visitRow.TokenNumber),
      status: visitRow.Status,
      reason: visitRow.Reason,
      visitAt: toIso(visitRow.VisitAt),
    },
    patient: {
      patientId: String(visitRow.PatientId),
      patientNumber: visitRow.PatientNumber,
      fullName: formatFullName(visitRow.FirstName, visitRow.LastName),
      ageYears: computeAgeYears(visitRow.DateOfBirth),
      gender: visitRow.Gender,
      phone: visitRow.Phone,
      bloodGroup: visitRow.BloodGroup,
      allergies: visitRow.Allergies,
      medicalNotes: visitRow.MedicalNotes,
    },
    consultation,
    amendments,
    previousConsultations: prevRes.recordset.map((p) => ({
      consultationId: String(p.ConsultationId),
      visitId: String(p.VisitId),
      visitDateKey: toDateOnly(p.VisitDateKey),
      tokenNumber: Number(p.TokenNumber),
      status: p.Status ?? "DRAFT",
      chiefComplaint: p.ChiefComplaint,
      diagnosis: p.Diagnosis,
      treatmentAdvice: p.TreatmentAdvice,
      followUpDate: p.FollowUpDate ? toDateOnly(p.FollowUpDate) : null,
      notes: p.Notes,
      vitals: mapVitalsRow(p),
      createdAt: toIso(p.CreatedAt),
    })),
    linkedInvoice,
    masters: { diseases, symptoms },
  };
}

async function upsertConsultationCore(
  visitId: string,
  input: z.infer<typeof saveConsultationSchema>,
  targetStatus: ConsultationStatus,
  actorUserId?: string,
): Promise<ConsultationWorkspacePayload> {
  if (!isValidBigIntId(visitId)) {
    throw new AppError("Invalid OPD visit identifier.", "INVALID_VISIT_ID", 400);
  }

  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  const pool = await connectSQLServer();
  const features = await detectSchemaFeatures(pool);
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

  try {
    const visitRes = await new sql.Request(transaction)
      .input("visitId", sql.BigInt, visitId)
      .query<{ VisitId: string; PatientId: string }>(`
        SELECT CONVERT(NVARCHAR(32), VisitId) AS VisitId, CONVERT(NVARCHAR(32), PatientId) AS PatientId
        FROM dbo.Visits WITH (UPDLOCK, HOLDLOCK)
        WHERE VisitId = @visitId;
      `);

    const visit = visitRes.recordset[0];
    if (!visit) {
      throw new AppError("OPD visit not found.", "VISIT_NOT_FOUND", 404);
    }

    const existingRes = await new sql.Request(transaction)
      .input("visitId", sql.BigInt, visitId)
      .query<{ ConsultationId: string; Status: string }>(`
        SELECT
          CONVERT(NVARCHAR(32), ConsultationId) AS ConsultationId,
          ${features.hasExtendedConsultation ? "Status" : "N'DRAFT' AS Status"}
        FROM dbo.Consultations WITH (UPDLOCK, HOLDLOCK)
        WHERE VisitId = @visitId;
      `);

    const existing = existingRes.recordset[0];
    if (existing && existing.Status === "FINALIZED") {
      throw new AppError(
        "This consultation is finalized and locked. Use an audited amendment to record corrections.",
        "CONSULTATION_FINALIZED",
        409,
      );
    }

    let consultationId = existing ? String(existing.ConsultationId) : "";

    if (!existing) {
      const req = new sql.Request(transaction)
        .input("visitId", sql.BigInt, visitId)
        .input("patientId", sql.BigInt, visit.PatientId)
        .input("chiefComplaint", sql.NVarChar(4000), input.chiefComplaint)
        .input("examination", sql.NVarChar(sql.MAX), input.examination)
        .input("diagnosis", sql.NVarChar(sql.MAX), input.diagnosis)
        .input("notes", sql.NVarChar(sql.MAX), input.notes);

      if (features.hasExtendedConsultation) {
        req
          .input("status", sql.NVarChar(20), targetStatus)
          .input("symptomDuration", sql.NVarChar(160), input.symptomDuration)
          .input("hpi", sql.NVarChar(sql.MAX), input.historyOfPresentIllness)
          .input("medicalHistory", sql.NVarChar(sql.MAX), input.medicalHistory)
          .input("provisionalDiagnosis", sql.NVarChar(sql.MAX), input.provisionalDiagnosis)
          .input("treatmentAdvice", sql.NVarChar(sql.MAX), input.treatmentAdvice)
          .input("followUpDate", sql.Date, input.followUpDate)
          .input("userId", sql.BigInt, userIdVal)
          .input("finalizedAt", sql.DateTime2, targetStatus === "FINALIZED" ? new Date() : null)
          .input("finalizedBy", sql.BigInt, targetStatus === "FINALIZED" ? userIdVal : null);

        const ins = await req.query<{ ConsultationId: string }>(`
          INSERT INTO dbo.Consultations (
            VisitId, PatientId, Status, ChiefComplaint, SymptomDuration,
            HistoryOfPresentIllness, MedicalHistory, Examination, ProvisionalDiagnosis,
            Diagnosis, TreatmentAdvice, FollowUpDate, Notes,
            CreatedByUserId, UpdatedByUserId, FinalizedByUserId, FinalizedAt
          )
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.ConsultationId) AS ConsultationId
          VALUES (
            @visitId, @patientId, @status, @chiefComplaint, @symptomDuration,
            @hpi, @medicalHistory, @examination, @provisionalDiagnosis,
            @diagnosis, @treatmentAdvice, @followUpDate, @notes,
            @userId, @userId, @finalizedBy, @finalizedAt
          );
        `);
        consultationId = String(ins.recordset[0]!.ConsultationId);
      } else {
        const ins = await req.query<{ ConsultationId: string }>(`
          INSERT INTO dbo.Consultations (VisitId, PatientId, ChiefComplaint, Examination, Diagnosis, Notes)
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.ConsultationId) AS ConsultationId
          VALUES (@visitId, @patientId, @chiefComplaint, @examination, @diagnosis, @notes);
        `);
        consultationId = String(ins.recordset[0]!.ConsultationId);
      }
    } else {
      const req = new sql.Request(transaction)
        .input("consultationId", sql.BigInt, consultationId)
        .input("chiefComplaint", sql.NVarChar(4000), input.chiefComplaint)
        .input("examination", sql.NVarChar(sql.MAX), input.examination)
        .input("diagnosis", sql.NVarChar(sql.MAX), input.diagnosis)
        .input("notes", sql.NVarChar(sql.MAX), input.notes);

      if (features.hasExtendedConsultation) {
        req
          .input("status", sql.NVarChar(20), targetStatus)
          .input("symptomDuration", sql.NVarChar(160), input.symptomDuration)
          .input("hpi", sql.NVarChar(sql.MAX), input.historyOfPresentIllness)
          .input("medicalHistory", sql.NVarChar(sql.MAX), input.medicalHistory)
          .input("provisionalDiagnosis", sql.NVarChar(sql.MAX), input.provisionalDiagnosis)
          .input("treatmentAdvice", sql.NVarChar(sql.MAX), input.treatmentAdvice)
          .input("followUpDate", sql.Date, input.followUpDate)
          .input("userId", sql.BigInt, userIdVal)
          .input("finalizedAt", sql.DateTime2, targetStatus === "FINALIZED" ? new Date() : null)
          .input("finalizedBy", sql.BigInt, targetStatus === "FINALIZED" ? userIdVal : null);

        await req.query(`
          UPDATE dbo.Consultations
          SET
            Status = @status,
            ChiefComplaint = @chiefComplaint,
            SymptomDuration = @symptomDuration,
            HistoryOfPresentIllness = @hpi,
            MedicalHistory = @medicalHistory,
            Examination = @examination,
            ProvisionalDiagnosis = @provisionalDiagnosis,
            Diagnosis = @diagnosis,
            TreatmentAdvice = @treatmentAdvice,
            FollowUpDate = @followUpDate,
            Notes = @notes,
            UpdatedByUserId = @userId,
            FinalizedByUserId = COALESCE(@finalizedBy, FinalizedByUserId),
            FinalizedAt = COALESCE(@finalizedAt, FinalizedAt),
            UpdatedAt = SYSUTCDATETIME()
          WHERE ConsultationId = @consultationId;
        `);
      } else {
        await req.query(`
          UPDATE dbo.Consultations
          SET
            ChiefComplaint = @chiefComplaint,
            Examination = @examination,
            Diagnosis = @diagnosis,
            Notes = @notes,
            UpdatedAt = SYSUTCDATETIME()
          WHERE ConsultationId = @consultationId;
        `);
      }
    }

    if (input.vitals) {
      const v = input.vitals;
      const { bmi } = calculateBmi(v.heightCm, v.weightKg);

      const vExist = await new sql.Request(transaction)
        .input("consultationId", sql.BigInt, consultationId)
        .query<{ VitalsId: string }>(`
          SELECT CONVERT(NVARCHAR(32), VitalsId) AS VitalsId
          FROM dbo.Vitals
          WHERE ConsultationId = @consultationId;
        `);

      const vReq = new sql.Request(transaction)
        .input("consultationId", sql.BigInt, consultationId)
        .input("systolic", sql.Int, v.systolicMmHg)
        .input("diastolic", sql.Int, v.diastolicMmHg)
        .input("pulse", sql.Int, v.pulseBpm)
        .input("temp", sql.Decimal(5, 2), v.temperatureC)
        .input("spo2", sql.Int, v.oxygenSaturation)
        .input("respRate", sql.Int, v.respiratoryRate)
        .input("height", sql.Decimal(6, 2), v.heightCm)
        .input("weight", sql.Decimal(7, 2), v.weightKg);

      if (features.hasExtendedConsultation) {
        vReq.input("bmi", sql.Decimal(5, 2), bmi).input("recordedBy", sql.BigInt, userIdVal);
      }

      if (!vExist.recordset[0]) {
        if (features.hasExtendedConsultation) {
          await vReq.query(`
            INSERT INTO dbo.Vitals (
              ConsultationId, SystolicMmHg, DiastolicMmHg, PulseBpm, TemperatureC,
              OxygenSaturation, RespiratoryRate, HeightCm, WeightKg, Bmi, RecordedByUserId
            )
            VALUES (
              @consultationId, @systolic, @diastolic, @pulse, @temp,
              @spo2, @respRate, @height, @weight, @bmi, @recordedBy
            );
          `);
        } else {
          await vReq.query(`
            INSERT INTO dbo.Vitals (
              ConsultationId, SystolicMmHg, DiastolicMmHg, PulseBpm, TemperatureC,
              OxygenSaturation, RespiratoryRate, HeightCm, WeightKg
            )
            VALUES (
              @consultationId, @systolic, @diastolic, @pulse, @temp,
              @spo2, @respRate, @height, @weight
            );
          `);
        }
      } else {
        if (features.hasExtendedConsultation) {
          await vReq.query(`
            UPDATE dbo.Vitals
            SET
              SystolicMmHg = @systolic,
              DiastolicMmHg = @diastolic,
              PulseBpm = @pulse,
              TemperatureC = @temp,
              OxygenSaturation = @spo2,
              RespiratoryRate = @respRate,
              HeightCm = @height,
              WeightKg = @weight,
              Bmi = @bmi,
              RecordedByUserId = @recordedBy,
              UpdatedAt = SYSUTCDATETIME()
            WHERE ConsultationId = @consultationId;
          `);
        } else {
          await vReq.query(`
            UPDATE dbo.Vitals
            SET
              SystolicMmHg = @systolic,
              DiastolicMmHg = @diastolic,
              PulseBpm = @pulse,
              TemperatureC = @temp,
              OxygenSaturation = @spo2,
              RespiratoryRate = @respRate,
              HeightCm = @height,
              WeightKg = @weight,
              UpdatedAt = SYSUTCDATETIME()
            WHERE ConsultationId = @consultationId;
          `);
        }
      }
    }

    // Sync OPD queue visit status atomically within the same transaction.
    if (targetStatus === "FINALIZED") {
      await new sql.Request(transaction)
        .input("visitId", sql.BigInt, visitId)
        .query(`
          UPDATE dbo.Visits
          SET Status = 'COMPLETED', UpdatedAt = SYSDATETIME()
          WHERE VisitId = @visitId
            AND Status IN ('WAITING', 'IN_CONSULTATION');
        `);
    } else {
      await new sql.Request(transaction)
        .input("visitId", sql.BigInt, visitId)
        .query(`
          UPDATE dbo.Visits
          SET Status = 'IN_CONSULTATION', UpdatedAt = SYSDATETIME()
          WHERE VisitId = @visitId
            AND Status = 'WAITING';
        `);
    }

    await transaction.commit();
  } catch (error) {
    await transaction.rollback().catch(() => undefined);
    throw error;
  }

  return getConsultationWorkspace(visitId);
}

export async function saveConsultationDraft(
  visitId: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<ConsultationWorkspacePayload> {
  const input = saveConsultationSchema.parse(rawInput);
  return upsertConsultationCore(visitId, input, input.status, actorUserId);
}

export async function finalizeConsultation(
  visitId: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<ConsultationWorkspacePayload> {
  const input = saveConsultationSchema.parse(rawInput);
  if (!input.chiefComplaint && !input.diagnosis && !input.provisionalDiagnosis) {
    throw new AppError(
      "Enter at least a chief complaint or diagnosis before finalizing.",
      "INCOMPLETE_CONSULTATION",
      400,
    );
  }
  return upsertConsultationCore(visitId, input, "FINALIZED", actorUserId);
}

export async function amendFinalizedConsultation(
  visitId: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<ConsultationWorkspacePayload> {
  if (!isValidBigIntId(visitId)) {
    throw new AppError("Invalid OPD visit identifier.", "INVALID_VISIT_ID", 400);
  }

  const input = amendConsultationSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  const pool = await connectSQLServer();
  const features = await detectSchemaFeatures(pool);

  if (!features.hasExtendedConsultation || !features.hasAmendmentsTable) {
    throw new AppError(
      "Audited amendments require Migration 005 (database/migrations/005_consultation_lifecycle_and_vitals.sql).",
      "AMENDMENTS_SCHEMA_MISSING",
      503,
    );
  }

  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

  try {
    const res = await new sql.Request(transaction)
      .input("visitId", sql.BigInt, visitId)
      .query<{
        ConsultationId: string;
        Status: string;
        Diagnosis: string | null;
        TreatmentAdvice: string | null;
        Notes: string | null;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), ConsultationId) AS ConsultationId,
          Status,
          Diagnosis,
          TreatmentAdvice,
          Notes
        FROM dbo.Consultations WITH (UPDLOCK, HOLDLOCK)
        WHERE VisitId = @visitId;
      `);

    const current = res.recordset[0];
    if (!current) {
      throw new AppError("Consultation not found.", "CONSULTATION_NOT_FOUND", 404);
    }
    if (current.Status !== "FINALIZED") {
      throw new AppError(
        "Only finalized consultations use audited amendments. Edit the draft directly.",
        "NOT_FINALIZED",
        409,
      );
    }

    await new sql.Request(transaction)
      .input("consultationId", sql.BigInt, current.ConsultationId)
      .input("userId", sql.BigInt, userIdVal)
      .input("reason", sql.NVarChar(500), input.reason)
      .input("prevDiag", sql.NVarChar(sql.MAX), current.Diagnosis)
      .input("newDiag", sql.NVarChar(sql.MAX), input.diagnosis)
      .input("prevNotes", sql.NVarChar(sql.MAX), current.Notes)
      .input("newNotes", sql.NVarChar(sql.MAX), input.notes)
      .input("prevAdvice", sql.NVarChar(sql.MAX), current.TreatmentAdvice)
      .input("newAdvice", sql.NVarChar(sql.MAX), input.treatmentAdvice)
      .query(`
        INSERT INTO dbo.ConsultationAmendments (
          ConsultationId, AmendedByUserId, Reason,
          PreviousDiagnosis, NewDiagnosis,
          PreviousNotes, NewNotes,
          PreviousTreatmentAdvice, NewTreatmentAdvice
        )
        VALUES (
          @consultationId, @userId, @reason,
          @prevDiag, @newDiag,
          @prevNotes, @newNotes,
          @prevAdvice, @newAdvice
        );
      `);

    await new sql.Request(transaction)
      .input("consultationId", sql.BigInt, current.ConsultationId)
      .input("userId", sql.BigInt, userIdVal)
      .input("newDiag", sql.NVarChar(sql.MAX), input.diagnosis)
      .input("newNotes", sql.NVarChar(sql.MAX), input.notes)
      .input("newAdvice", sql.NVarChar(sql.MAX), input.treatmentAdvice)
      .query(`
        UPDATE dbo.Consultations
        SET
          Diagnosis = @newDiag,
          Notes = @newNotes,
          TreatmentAdvice = @newAdvice,
          CorrectionCount = CorrectionCount + 1,
          UpdatedByUserId = @userId,
          UpdatedAt = SYSUTCDATETIME()
        WHERE ConsultationId = @consultationId;
      `);

    await transaction.commit();
  } catch (error) {
    await transaction.rollback().catch(() => undefined);
    throw error;
  }

  return getConsultationWorkspace(visitId);
}
