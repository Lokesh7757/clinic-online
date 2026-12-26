import { z } from "zod";

export const wardCreateSchema = z.object({
  wardName: z.string().trim().min(2).max(120),
  wardType: z.enum([
    "GENERAL",
    "SEMI_PRIVATE",
    "PRIVATE",
    "ICU",
    "OBSERVATION",
    "ISOLATION",
    "OTHER",
  ]),
  description: z.string().trim().max(500).nullable().optional(),
  defaultBedRate: z.coerce.number().min(0).default(0),
});

export const bedCreateSchema = z.object({
  wardId: z.string().uuid(),
  bedNumber: z.string().trim().min(1).max(40),
  dailyRate: z.coerce.number().min(0).nullable().optional(),
  status: z.enum(["AVAILABLE", "MAINTENANCE", "INACTIVE"]).default("AVAILABLE"),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const admissionCreateSchema = z.object({
  patientId: z.string().uuid(),
  admittingDoctorId: z.string().uuid().optional(),
  wardId: z.string().uuid(),
  bedId: z.string().uuid(),
  admissionType: z.enum(["PLANNED", "EMERGENCY"]).default("PLANNED"),
  admittedAt: z.string().datetime().optional(),
  admissionReason: z.string().trim().min(3).max(500),
  provisionalDiagnosis: z.string().trim().max(1000).nullable().optional(),
  initialObservations: z.string().trim().max(4000).nullable().optional(),
});

export const admissionStatusUpdateSchema = z.object({
  status: z.enum([
    "ADMITTED",
    "UNDER_TREATMENT",
    "READY_FOR_DISCHARGE",
    "CANCELLED",
  ]),
  cancellationReason: z.string().trim().max(500).optional(),
});

export const observationCreateSchema = z.object({
  observedAt: z.string().datetime().optional(),
  bpSystolic: z.coerce.number().int().min(40).max(300).nullable().optional(),
  bpDiastolic: z.coerce.number().int().min(20).max(200).nullable().optional(),
  pulseRate: z.coerce.number().int().min(20).max(250).nullable().optional(),
  temperatureC: z.coerce.number().min(30).max(45).nullable().optional(),
  respiratoryRate: z.coerce.number().int().min(5).max(80).nullable().optional(),
  spo2: z.coerce.number().int().min(50).max(100).nullable().optional(),
  heightCm: z.coerce.number().min(30).max(250).nullable().optional(),
  weightKg: z.coerce.number().min(0.5).max(350).nullable().optional(),
  bloodGlucoseMgDl: z.coerce.number().min(10).max(1000).nullable().optional(),
  observations: z.string().trim().max(4000).nullable().optional(),
});

export const progressNoteCreateSchema = z.object({
  noteType: z.enum(["DOCTOR_PROGRESS", "NURSING", "OBSERVATION"]).default("DOCTOR_PROGRESS"),
  noteText: z.string().trim().min(3).max(8000),
  clinicalInstructions: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(["DRAFT", "COMPLETED"]).default("COMPLETED"),
  recordedAt: z.string().datetime().optional(),
});

export const progressNoteAmendSchema = z.object({
  noteId: z.string().uuid(),
  noteText: z.string().trim().min(3).max(8000),
  clinicalInstructions: z.string().trim().max(4000).nullable().optional(),
  reason: z.string().trim().min(3, "Amendment reason is required.").max(500),
});

export const medicineOrderCreateSchema = z.object({
  medicineId: z.string().uuid(),
  medicineNameSnapshot: z.string().trim().min(1).max(160),
  strengthSnapshot: z.string().trim().max(80).nullable().optional(),
  dosageFormSnapshot: z.string().trim().min(1).max(40),
  dose: z.string().trim().min(1).max(80),
  route: z.string().trim().min(1).max(40).default("ORAL"),
  frequencyType: z.enum([
    "QD",
    "BID",
    "TID",
    "QID",
    "EVERY_N_HOURS",
    "PRN",
    "ONCE",
  ]),
  intervalHours: z.coerce.number().int().min(1).max(72).nullable().optional(),
  scheduledTimes: z
    .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM 24h format."))
    .max(12)
    .default([]),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().nullable().optional(),
  durationText: z.string().trim().max(80).nullable().optional(),
  mealTiming: z.string().trim().max(40).nullable().optional(),
  specialInstructions: z.string().trim().max(500).nullable().optional(),
  status: z.enum(["DRAFT", "ACTIVE"]).default("ACTIVE"),
});

export const medicineOrderUpdateSchema = z.object({
  status: z.enum(["ACTIVE", "DISCONTINUED", "COMPLETED"]).optional(),
  discontinuationReason: z.string().trim().max(500).optional(),
  dose: z.string().trim().min(1).max(80).optional(),
  specialInstructions: z.string().trim().max(500).nullable().optional(),
});

export const marRecordSchema = z
  .object({
    scheduleId: z.string().uuid().nullable().optional(),
    scheduledAt: z.string().datetime(),
    administeredAt: z.string().datetime().nullable().optional(),
    doseAdministered: z.string().trim().min(1).max(80),
    route: z.string().trim().min(1).max(40),
    status: z.enum([
      "SCHEDULED",
      "ADMINISTERED",
      "MISSED",
      "HELD",
      "REFUSED",
      "CANCELLED",
    ]),
    reason: z.string().trim().max(500).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    supplySource: z.enum(["IN_CLINIC", "EXTERNAL"]).default("EXTERNAL"),
    stockBatchId: z.string().uuid().nullable().optional(),
    quantityDispensed: z.coerce.number().positive().max(10000).optional(),
  })
  .refine(
    (data) => {
      if (["MISSED", "HELD", "REFUSED"].includes(data.status)) {
        return Boolean(data.reason && data.reason.trim().length >= 3);
      }
      return true;
    },
    {
      message: "A reason is required when marking a dose as MISSED, HELD, or REFUSED.",
      path: ["reason"],
    },
  );

export const transferCreateSchema = z.object({
  toWardId: z.string().uuid(),
  toBedId: z.string().uuid(),
  transferredAt: z.string().datetime().optional(),
  reason: z.string().trim().min(3).max(500),
});

export const dischargeCreateSchema = z.object({
  dischargedAt: z.string().datetime().optional(),
  dischargeStatus: z.enum(["RECOVERED", "IMPROVED", "REFERRED", "LAMA", "EXPIRED"]),
  finalDiagnosis: z.string().trim().min(2).max(1000),
  summaryText: z.string().trim().min(10, "Discharge summary text is required.").max(12000),
  treatmentProvided: z.string().trim().max(8000).nullable().optional(),
  proceduresText: z.string().trim().max(4000).nullable().optional(),
  dischargeMedicines: z.string().trim().max(8000).nullable().optional(),
  followUpInstructions: z.string().trim().max(1000).nullable().optional(),
  languageCode: z.enum(["en", "hi", "mr", "kn"]).default("en"),
  amendmentReason: z.string().trim().max(500).optional(),
});

export const ipdChargeCreateSchema = z.object({
  categoryCode: z.enum([
    "ADMISSION",
    "BED",
    "NURSING",
    "DOCTOR_VISIT",
    "PROCEDURE",
    "INVESTIGATION",
    "MEDICINE",
    "OTHER",
  ]),
  chargeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format."),
  description: z.string().trim().min(2).max(255),
  quantity: z.coerce.number().positive().max(10000),
  unitPrice: z.coerce.number().min(0),
  discountAmount: z.coerce.number().min(0).default(0),
  idempotencyKey: z.string().trim().max(120).optional(),
});
