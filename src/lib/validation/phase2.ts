import { z } from "zod";

export const dosageFormSchema = z.enum([
  "TABLET",
  "CAPSULE",
  "SYRUP",
  "INJECTION",
  "DROPS",
  "CREAM",
  "OINTMENT",
  "POWDER",
  "OTHER",
]);

export const companyCreateSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(160),
  description: z.string().trim().max(500).optional(),
  contactNumber: z.string().trim().max(30).optional(),
  address: z.string().trim().max(500).optional(),
});

export const companyUpdateSchema = companyCreateSchema.extend({
  isActive: z.boolean().optional(),
});

export const medicineCreateSchema = z.object({
  companyId: z.string().uuid("Select a valid company."),
  medicineName: z.string().trim().min(2, "Medicine name is required.").max(160),
  genericName: z.string().trim().max(160).optional(),
  strength: z.string().trim().max(80).optional(),
  dosageForm: dosageFormSchema,
  description: z.string().trim().max(500).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000).default(10),
});

export const medicineUpdateSchema = medicineCreateSchema.extend({
  isActive: z.boolean().optional(),
});

export const diseaseCreateSchema = z.object({
  diseaseName: z.string().trim().min(2, "Disease name is required.").max(160),
  code: z.string().trim().max(40).optional(),
  description: z.string().trim().max(500).optional(),
});

export const symptomCreateSchema = z.object({
  symptomName: z.string().trim().min(2, "Symptom name is required.").max(160),
  description: z.string().trim().max(500).optional(),
});

export const visitCreateSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  doctorId: z.string().uuid().optional(),
  visitType: z.enum(["NEW_CONSULTATION", "FOLLOW_UP"]),
  chiefComplaint: z.string().trim().max(500).optional(),
});

export const visitStatusUpdateSchema = z
  .object({
    visitStatus: z.enum(["WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELLED"]),
    cancellationReason: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => data.visitStatus !== "CANCELLED" || (data.cancellationReason && data.cancellationReason.length >= 3),
    { message: "Cancellation reason is required.", path: ["cancellationReason"] },
  );

export const vitalsCreateSchema = z.object({
  bpSystolic: z.coerce.number().int().min(40).max(300).optional(),
  bpDiastolic: z.coerce.number().int().min(20).max(200).optional(),
  pulseRate: z.coerce.number().int().min(20).max(250).optional(),
  temperatureC: z.coerce.number().min(30).max(45).optional(),
  weightKg: z.coerce.number().min(0.5).max(350).optional(),
  heightCm: z.coerce.number().min(25).max(250).optional(),
  spo2: z.coerce.number().int().min(50).max(100).optional(),
  respiratoryRate: z.coerce.number().int().min(5).max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const consultationUpsertSchema = z.object({
  chiefComplaints: z.string().trim().max(8000).optional(),
  historyOfPresentIllness: z.string().trim().max(8000).optional(),
  medicalHistoryNotes: z.string().trim().max(8000).optional(),
  examinationFindings: z.string().trim().max(8000).optional(),
  clinicalAssessment: z.string().trim().max(8000).optional(),
  diagnosis: z.string().trim().max(1000).optional(),
  treatmentPlan: z.string().trim().max(8000).optional(),
  followUpDate: z.string().trim().optional(),
  symptomIds: z.array(z.string().uuid()).default([]),
  diseaseIds: z.array(z.string().uuid()).default([]),
  complete: z.boolean().default(false),
  amendmentReason: z.string().trim().max(500).optional(),
});

export const prescriptionItemInputSchema = z.object({
  medicineId: z.string().uuid().optional(),
  medicineNameSnapshot: z.string().trim().min(1, "Medicine name is required.").max(160),
  strengthSnapshot: z.string().trim().max(80).optional(),
  dosageFormSnapshot: dosageFormSchema,
  dose: z.string().trim().min(1, "Dose is required.").max(80),
  route: z.string().trim().max(60).optional(),
  frequency: z.string().trim().min(1, "Frequency is required.").max(80),
  duration: z.string().trim().min(1, "Duration is required.").max(80),
  quantity: z.coerce.number().positive("Quantity must be positive.").max(10000),
  mealTiming: z
    .enum(["BEFORE_FOOD", "AFTER_FOOD", "WITH_FOOD", "EMPTY_STOMACH", "NOT_SPECIFIED"])
    .default("NOT_SPECIFIED"),
  timeOfDay: z.string().trim().max(120).optional(),
  specialInstructions: z.string().trim().max(500).optional(),
});

export const prescriptionCreateSchema = z.object({
  consultationId: z.string().uuid(),
  diagnosisReference: z.string().trim().max(1000).optional(),
  generalInstructions: z.string().trim().max(2000).optional(),
  followUpDate: z.string().trim().optional(),
  fulfillmentType: z.enum(["IN_CLINIC", "EXTERNAL", "MIXED"]).default("EXTERNAL"),
  finalize: z.boolean().default(false),
  items: z.array(prescriptionItemInputSchema).min(1, "Add at least one medicine."),
});

export const stockBatchCreateSchema = z.object({
  medicineId: z.string().uuid("Select a valid medicine."),
  batchNumber: z.string().trim().min(1, "Batch number is required.").max(80),
  manufacturingDate: z.string().trim().optional(),
  expiryDate: z.string().trim().min(1, "Expiry date is required."),
  purchasePrice: z.coerce.number().min(0, "Purchase price cannot be negative."),
  sellingPrice: z.coerce.number().min(0, "Selling price cannot be negative."),
  initialQuantity: z.coerce.number().positive("Quantity must be greater than zero.").max(1000000),
  supplier: z.string().trim().max(160).optional(),
  receivedDate: z.string().trim().optional(),
});

export const stockAdjustmentSchema = z.object({
  batchId: z.string().uuid(),
  movementType: z.enum(["ADJUSTMENT_IN", "ADJUSTMENT_OUT", "EXPIRY_WRITEOFF"]),
  quantity: z.coerce.number().positive("Quantity must be greater than zero.").max(1000000),
  reason: z.string().trim().min(3, "Reason is required for stock adjustments.").max(500),
});

export const dispensingCreateSchema = z.object({
  prescriptionId: z.string().uuid(),
  fulfillmentType: z.enum(["IN_CLINIC", "EXTERNAL"]),
  items: z
    .array(
      z.object({
        prescriptionItemId: z.string().uuid(),
        medicineId: z.string().uuid(),
        batchId: z.string().uuid(),
        quantityDispensed: z.coerce.number().positive().max(100000),
      }),
    )
    .default([]),
});

export const invoiceCreateSchema = z.object({
  patientId: z.string().uuid(),
  visitId: z.string().uuid(),
  consultationFee: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxAmount: z.coerce.number().min(0).default(0),
  lines: z
    .array(
      z.object({
        medicineId: z.string().uuid().optional(),
        description: z.string().trim().min(1).max(255),
        quantity: z.coerce.number().positive().max(100000),
        unitPrice: z.coerce.number().min(0),
      }),
    )
    .default([]),
});

export const paymentCreateSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive("Payment amount must be greater than zero."),
  paymentMethod: z.enum(["CASH", "UPI", "OTHER"]),
  transactionReference: z.string().trim().max(120).optional(),
});
