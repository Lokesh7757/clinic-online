import { AppError } from "@/lib/errors";
import { calculateInvoiceTotals, clinicBusinessDateKey } from "@/lib/money-decimal";
import {
  companyCreateSchema,
  companyUpdateSchema,
  consultationUpsertSchema,
  diseaseCreateSchema,
  dispensingCreateSchema,
  invoiceCreateSchema,
  medicineCreateSchema,
  medicineUpdateSchema,
  paymentCreateSchema,
  prescriptionCreateSchema,
  stockAdjustmentSchema,
  stockBatchCreateSchema,
  symptomCreateSchema,
  visitCreateSchema,
  visitStatusUpdateSchema,
  vitalsCreateSchema,
} from "@/lib/validation/phase2";
import {
  assertCanAccessPatient,
  assertCanManageClinicSettings,
  shouldScopePatientQueryToOwner,
} from "@/server/policies/patient-policy";
import type { AuditLogRepository, PatientRepository } from "@/server/repositories/interfaces";
import type {
  BillingRepository,
  ConsultationRepository,
  InventoryRepository,
  MasterRepository,
  OpdRepository,
  PrescriptionRepository,
} from "@/server/repositories/phase2-interfaces";
import type { AuthenticatedActor, ClinicAdminPatientAccess } from "@/types/phase1";
import type { DosageForm, VisitStatus } from "@/types/phase2";

export interface Phase2Dependencies {
  masterRepo: MasterRepository;
  opdRepo: OpdRepository;
  consultationRepo: ConsultationRepository;
  prescriptionRepo: PrescriptionRepository;
  inventoryRepo: InventoryRepository;
  billingRepo: BillingRepository;
  patientRepo: PatientRepository;
  auditRepo: AuditLogRepository;
  adminAccessPolicy: ClinicAdminPatientAccess;
  clinicTimeZone: string;
}

export async function createCompanyService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  assertCanManageClinicSettings(actor);
  const input = companyCreateSchema.parse(rawInput);
  const company = await deps.masterRepo.createCompany(actor.clinicId, actor.id, input);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "COMPANY_CREATED",
    entityType: "Company",
    entityId: company.id,
    description: `Created medicine company ${company.companyName}.`,
  });
  return company;
}

export async function updateCompanyService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  companyId: string,
  rawInput: unknown,
) {
  assertCanManageClinicSettings(actor);
  const input = companyUpdateSchema.parse(rawInput);
  const updated = await deps.masterRepo.updateCompany(actor.clinicId, companyId, input);
  if (!updated) throw new AppError("Company not found.", "COMPANY_NOT_FOUND", 404);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "COMPANY_UPDATED",
    entityType: "Company",
    entityId: updated.id,
    description: `Updated company ${updated.companyName} (active=${updated.isActive}).`,
  });
  return updated;
}

export async function createMedicineService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  assertCanManageClinicSettings(actor);
  const input = medicineCreateSchema.parse(rawInput);
  const company = await deps.masterRepo.findCompanyById(actor.clinicId, input.companyId);
  if (!company) throw new AppError("Company not found.", "COMPANY_NOT_FOUND", 404);
  if (!company.isActive) {
    throw new AppError("Inactive companies cannot be used for new medicines.", "COMPANY_INACTIVE", 409);
  }
  const medicine = await deps.masterRepo.createMedicine(actor.clinicId, actor.id, input);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "MEDICINE_CREATED",
    entityType: "Medicine",
    entityId: medicine.id,
    description: `Created medicine ${medicine.medicineName}.`,
  });
  return medicine;
}

export async function updateMedicineService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  medicineId: string,
  rawInput: unknown,
) {
  assertCanManageClinicSettings(actor);
  const input = medicineUpdateSchema.parse(rawInput);
  const company = await deps.masterRepo.findCompanyById(actor.clinicId, input.companyId);
  if (!company) throw new AppError("Company not found.", "COMPANY_NOT_FOUND", 404);
  const updated = await deps.masterRepo.updateMedicine(actor.clinicId, medicineId, input);
  if (!updated) throw new AppError("Medicine not found.", "MEDICINE_NOT_FOUND", 404);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "MEDICINE_UPDATED",
    entityType: "Medicine",
    entityId: updated.id,
    description: `Updated medicine ${updated.medicineName} (active=${updated.isActive}).`,
  });
  return updated;
}

export async function listMedicinesService(
  deps: Pick<Phase2Dependencies, "masterRepo">,
  actor: AuthenticatedActor,
  filter: { q?: string; companyId?: string; dosageForm?: DosageForm; activeOnly?: boolean },
) {
  if (actor.status !== "ACTIVE") throw new AppError("Account inactive.", "FORBIDDEN", 403);
  return deps.masterRepo.listMedicines(actor.clinicId, filter);
}

export async function createDiseaseService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  if (actor.status !== "ACTIVE" || (actor.role !== "DOCTOR" && actor.role !== "CLINIC_ADMIN")) {
    throw new AppError("Not authorized to manage disease master.", "FORBIDDEN", 403);
  }
  const input = diseaseCreateSchema.parse(rawInput);
  const disease = await deps.masterRepo.createDisease(actor.clinicId, actor.id, input);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "DISEASE_CREATED",
    entityType: "Disease",
    entityId: disease.id,
    description: `Added disease master entry ${disease.diseaseName}.`,
  });
  return disease;
}

export async function createSymptomService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  if (actor.status !== "ACTIVE" || (actor.role !== "DOCTOR" && actor.role !== "CLINIC_ADMIN")) {
    throw new AppError("Not authorized to manage symptom master.", "FORBIDDEN", 403);
  }
  const input = symptomCreateSchema.parse(rawInput);
  const symptom = await deps.masterRepo.createSymptom(actor.clinicId, actor.id, input);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "SYMPTOM_CREATED",
    entityType: "Symptom",
    entityId: symptom.id,
    description: `Added symptom master entry ${symptom.symptomName}.`,
  });
  return symptom;
}

export async function createOpdVisitService(
  deps: Pick<Phase2Dependencies, "opdRepo" | "patientRepo" | "auditRepo" | "adminAccessPolicy" | "clinicTimeZone">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  const input = visitCreateSchema.parse(rawInput);
  const patient = await deps.patientRepo.findById(actor.clinicId, input.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  if (!patient.isActive) throw new AppError("Inactive patients cannot be registered for OPD.", "PATIENT_INACTIVE", 409);

  assertCanAccessPatient(actor, patient, "view_demographics", deps.adminAccessPolicy);
  const doctorId = actor.role === "CLINIC_ADMIN" && input.doctorId ? input.doctorId : patient.ownerDoctorId;
  const businessDate = clinicBusinessDateKey(new Date(), deps.clinicTimeZone);

  const visit = await deps.opdRepo.createVisitWithAtomicToken({
    clinicId: actor.clinicId,
    patientId: patient.id,
    doctorId,
    businessDate,
    visitType: input.visitType,
    chiefComplaint: input.chiefComplaint,
    createdBy: actor.id,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "OPD_VISIT_CREATED",
    entityType: "Visit",
    entityId: visit.id,
    description: `Registered OPD visit token #${visit.tokenNumber} on ${businessDate}.`,
  });
  return visit;
}

export async function listOpdVisitsService(
  deps: Pick<Phase2Dependencies, "opdRepo" | "adminAccessPolicy" | "clinicTimeZone">,
  actor: AuthenticatedActor,
  filter: { businessDate?: string; doctorId?: string; status?: VisitStatus },
) {
  if (actor.status !== "ACTIVE") throw new AppError("Account inactive.", "FORBIDDEN", 403);
  const scoped = shouldScopePatientQueryToOwner(actor, deps.adminAccessPolicy);
  return deps.opdRepo.listVisits(actor.clinicId, {
    businessDate: filter.businessDate ?? clinicBusinessDateKey(new Date(), deps.clinicTimeZone),
    doctorId: scoped ? actor.id : filter.doctorId,
    status: filter.status,
  });
}

export async function updateOpdVisitStatusService(
  deps: Pick<Phase2Dependencies, "opdRepo" | "patientRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  visitId: string,
  rawInput: unknown,
) {
  const input = visitStatusUpdateSchema.parse(rawInput);
  const visit = await deps.opdRepo.findVisitById(actor.clinicId, visitId);
  if (!visit) throw new AppError("Visit not found.", "VISIT_NOT_FOUND", 404);
  const patient = await deps.patientRepo.findById(actor.clinicId, visit.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "view_clinical", deps.adminAccessPolicy);

  const updated = await deps.opdRepo.updateVisitStatus(
    actor.clinicId,
    visitId,
    input.visitStatus,
    input.cancellationReason,
  );
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "OPD_VISIT_STATUS_UPDATED",
    entityType: "Visit",
    entityId: visitId,
    description: `Updated visit token #${visit.tokenNumber} status to ${input.visitStatus}.`,
  });
  return updated;
}

export async function saveConsultationService(
  deps: Pick<Phase2Dependencies, "opdRepo" | "patientRepo" | "consultationRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  visitId: string,
  rawInput: unknown,
) {
  const input = consultationUpsertSchema.parse(rawInput);
  const visit = await deps.opdRepo.findVisitById(actor.clinicId, visitId);
  if (!visit) throw new AppError("Visit not found.", "VISIT_NOT_FOUND", 404);
  const patient = await deps.patientRepo.findById(actor.clinicId, visit.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "manage_notes", deps.adminAccessPolicy);

  const consultation = await deps.consultationRepo.upsertConsultation({
    clinicId: actor.clinicId,
    visitId: visit.id,
    patientId: patient.id,
    doctorId: visit.doctorId,
    ...input,
    editedBy: actor.id,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: input.complete ? "CONSULTATION_COMPLETED" : "CONSULTATION_SAVED",
    entityType: "Consultation",
    entityId: consultation.id,
    description: input.amendmentReason
      ? "Amended completed consultation with revision snapshot."
      : `Saved consultation (${consultation.status}).`,
  });
  return consultation;
}

export async function recordVitalsService(
  deps: Pick<Phase2Dependencies, "opdRepo" | "patientRepo" | "consultationRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  visitId: string,
  rawInput: unknown,
) {
  const input = vitalsCreateSchema.parse(rawInput);
  const visit = await deps.opdRepo.findVisitById(actor.clinicId, visitId);
  if (!visit) throw new AppError("Visit not found.", "VISIT_NOT_FOUND", 404);
  const patient = await deps.patientRepo.findById(actor.clinicId, visit.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "manage_notes", deps.adminAccessPolicy);

  const existing = await deps.consultationRepo.findByVisitId(actor.clinicId, visitId);
  const vitals = await deps.consultationRepo.addVitals({
    clinicId: actor.clinicId,
    patientId: patient.id,
    visitId: visit.id,
    consultationId: existing?.id ?? null,
    ...input,
    recordedBy: actor.id,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "VITALS_RECORDED",
    entityType: "ConsultationVitals",
    entityId: vitals.id,
    description: "Recorded patient vitals measurement.",
  });
  return vitals;
}

export async function createPrescriptionService(
  deps: Pick<Phase2Dependencies, "consultationRepo" | "patientRepo" | "prescriptionRepo" | "masterRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  const input = prescriptionCreateSchema.parse(rawInput);
  const consultation = await deps.consultationRepo.findById(actor.clinicId, input.consultationId);
  if (!consultation) throw new AppError("Consultation not found.", "CONSULTATION_NOT_FOUND", 404);
  const patient = await deps.patientRepo.findById(actor.clinicId, consultation.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "manage_notes", deps.adminAccessPolicy);

  for (const item of input.items) {
    if (item.medicineId) {
      const med = await deps.masterRepo.findMedicineById(actor.clinicId, item.medicineId);
      if (!med) throw new AppError("Selected medicine was not found.", "MEDICINE_NOT_FOUND", 404);
      if (!med.isActive) throw new AppError(`Medicine "${med.medicineName}" is inactive.`, "MEDICINE_INACTIVE", 409);
    }
  }

  const rx = await deps.prescriptionRepo.create({
    clinicId: actor.clinicId,
    patientId: patient.id,
    visitId: consultation.visitId,
    consultationId: consultation.id,
    doctorId: consultation.doctorId,
    diagnosisReference: input.diagnosisReference,
    generalInstructions: input.generalInstructions,
    followUpDate: input.followUpDate,
    fulfillmentType: input.fulfillmentType,
    finalize: input.finalize,
    items: input.items,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: input.finalize ? "PRESCRIPTION_FINALIZED" : "PRESCRIPTION_CREATED",
    entityType: "Prescription",
    entityId: rx.id,
    description: `Created prescription with ${rx.items.length} item(s).`,
  });
  return rx;
}

export async function addStockBatchService(
  deps: Pick<Phase2Dependencies, "masterRepo" | "inventoryRepo" | "auditRepo" | "clinicTimeZone">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  assertCanManageClinicSettings(actor);
  const input = stockBatchCreateSchema.parse(rawInput);
  const med = await deps.masterRepo.findMedicineById(actor.clinicId, input.medicineId);
  if (!med) throw new AppError("Medicine not found.", "MEDICINE_NOT_FOUND", 404);
  const receivedDate = input.receivedDate ?? clinicBusinessDateKey(new Date(), deps.clinicTimeZone);
  const batch = await deps.inventoryRepo.addBatch({
    clinicId: actor.clinicId,
    ...input,
    receivedDate,
    createdBy: actor.id,
  });
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "STOCK_BATCH_ADDED",
    entityType: "StockBatch",
    entityId: batch.id,
    description: `Added batch ${batch.batchNumber} (${batch.initialQuantity} units).`,
  });
  return batch;
}

export async function adjustStockService(
  deps: Pick<Phase2Dependencies, "inventoryRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  assertCanManageClinicSettings(actor);
  const input = stockAdjustmentSchema.parse(rawInput);
  const batch = await deps.inventoryRepo.adjustStock({
    clinicId: actor.clinicId,
    ...input,
    createdBy: actor.id,
  });
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "STOCK_ADJUSTED",
    entityType: "StockBatch",
    entityId: batch.id,
    description: `Stock adjustment (${input.movementType}: ${input.quantity}).`,
  });
  return batch;
}

export async function dispensePrescriptionService(
  deps: Pick<Phase2Dependencies, "prescriptionRepo" | "patientRepo" | "inventoryRepo" | "auditRepo" | "adminAccessPolicy" | "clinicTimeZone">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  const input = dispensingCreateSchema.parse(rawInput);
  const rx = await deps.prescriptionRepo.findById(actor.clinicId, input.prescriptionId);
  if (!rx) throw new AppError("Prescription not found.", "PRESCRIPTION_NOT_FOUND", 404);
  const patient = await deps.patientRepo.findById(actor.clinicId, rx.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "view_clinical", deps.adminAccessPolicy);

  if (input.fulfillmentType === "IN_CLINIC" && input.items.length === 0) {
    throw new AppError("Select at least one batch item for in-clinic dispensing.", "MISSING_DISPENSE_ITEMS", 400);
  }

  const businessDate = clinicBusinessDateKey(new Date(), deps.clinicTimeZone);
  const dispensing = await deps.inventoryRepo.dispenseInTransaction({
    clinicId: actor.clinicId,
    patientId: rx.patientId,
    visitId: rx.visitId,
    prescriptionId: rx.id,
    fulfillmentType: input.fulfillmentType,
    dispensedBy: actor.id,
    businessDate,
    items: input.fulfillmentType === "EXTERNAL" ? [] : input.items,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PRESCRIPTION_DISPENSED",
    entityType: "Dispensing",
    entityId: dispensing.id,
    description: `Recorded ${input.fulfillmentType} fulfillment (${dispensing.items.length} batch line(s)).`,
  });
  return dispensing;
}

export async function createInvoiceService(
  deps: Pick<Phase2Dependencies, "billingRepo" | "patientRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  const input = invoiceCreateSchema.parse(rawInput);
  const patient = await deps.patientRepo.findById(actor.clinicId, input.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "view_demographics", deps.adminAccessPolicy);

  const totals = calculateInvoiceTotals(
    input.consultationFee,
    input.lines.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice })),
    input.discountAmount,
    input.taxAmount,
    0,
  );

  const invoice = await deps.billingRepo.createInvoice({
    clinicId: actor.clinicId,
    patientId: patient.id,
    visitId: input.visitId,
    consultationFee: totals.consultationFee,
    medicineAmount: totals.medicineAmount,
    discountAmount: totals.discountAmount,
    taxAmount: totals.taxAmount,
    totalAmount: totals.totalAmount,
    outstandingAmount: totals.outstandingAmount,
    createdBy: actor.id,
    lines: input.lines.map((l, idx) => ({
      medicineId: l.medicineId,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      lineTotal: totals.lineTotals[idx] ?? 0,
    })),
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "INVOICE_CREATED",
    entityType: "Invoice",
    entityId: invoice.id,
    description: `Generated invoice ${invoice.invoiceNumber} (total INR ${invoice.totalAmount.toFixed(2)}).`,
  });
  return invoice;
}

export async function recordPaymentService(
  deps: Pick<Phase2Dependencies, "billingRepo" | "patientRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  const input = paymentCreateSchema.parse(rawInput);
  const invoice = await deps.billingRepo.findInvoiceById(actor.clinicId, input.invoiceId);
  if (!invoice) throw new AppError("Invoice not found.", "INVOICE_NOT_FOUND", 404);
  const patient = await deps.patientRepo.findById(actor.clinicId, invoice.patientId);
  if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  assertCanAccessPatient(actor, patient, "view_demographics", deps.adminAccessPolicy);

  const payment = await deps.billingRepo.recordPayment({
    clinicId: actor.clinicId,
    invoiceId: invoice.id,
    patientId: invoice.patientId,
    amount: input.amount,
    paymentMethod: input.paymentMethod,
    transactionReference: input.transactionReference,
    recordedBy: actor.id,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PAYMENT_RECORDED",
    entityType: "Payment",
    entityId: payment.id,
    description: `Recorded ${payment.paymentMethod} payment of INR ${payment.amount.toFixed(2)} for ${invoice.invoiceNumber}.`,
  });
  return payment;
}

export async function getDashboardSummaryService(
  deps: Pick<Phase2Dependencies, "billingRepo" | "adminAccessPolicy" | "clinicTimeZone">,
  actor: AuthenticatedActor,
) {
  if (actor.status !== "ACTIVE") throw new AppError("Account inactive.", "FORBIDDEN", 403);
  const businessDate = clinicBusinessDateKey(new Date(), deps.clinicTimeZone);
  const ownerScope = shouldScopePatientQueryToOwner(actor, deps.adminAccessPolicy) ? actor.id : undefined;
  return deps.billingRepo.getDashboardSummary(actor.clinicId, businessDate, ownerScope);
}
