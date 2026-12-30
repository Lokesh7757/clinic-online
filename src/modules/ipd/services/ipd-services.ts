import { AppError } from "@/lib/errors";
import { paiseToRupees } from "@/lib/money-decimal";
import type { IpdRepository } from "@/modules/ipd/repositories/interfaces";
import {
  admissionCreateSchema,
  admissionStatusUpdateSchema,
  bedCreateSchema,
  dischargeCreateSchema,
  ipdChargeCreateSchema,
  marRecordSchema,
  medicineOrderCreateSchema,
  medicineOrderUpdateSchema,
  observationCreateSchema,
  progressNoteAmendSchema,
  progressNoteCreateSchema,
  transferCreateSchema,
  wardCreateSchema,
} from "@/modules/ipd/schemas";
import {
  buildDailyBedChargeKey,
  calculateIpdChargeLineTotal,
  canTransitionAdmissionStatus,
  sumIpdChargesPaise,
} from "@/modules/ipd/services/ipd-rules";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";
import type { PatientRepository } from "@/server/repositories/interfaces";
import type {
  AuthenticatedActor,
  ClinicAdminPatientAccess,
} from "@/types/phase1";

export interface IpdServiceDependencies {
  ipdRepo: IpdRepository;
  patientRepo: PatientRepository;
  adminAccessPolicy: ClinicAdminPatientAccess;
}

async function assertAdmissionAccess(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  action: "view_demographics" | "view_clinical" | "manage_notes",
) {
  const admission = await deps.ipdRepo.findAdmissionById(actor.clinicId, admissionId);
  if (!admission) {
    throw new AppError("IPD admission not found.", "ADMISSION_NOT_FOUND", 404);
  }
  const patient = await deps.patientRepo.findById(actor.clinicId, admission.patientId);
  if (!patient) {
    throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  }
  assertCanAccessPatient(actor, patient, action, deps.adminAccessPolicy);
  return { admission, patient };
}

export async function createWardService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  if (actor.role !== "CLINIC_ADMIN") {
    throw new AppError("Only clinic administrators can create wards.", "FORBIDDEN", 403);
  }
  const input = wardCreateSchema.parse(rawInput);
  return deps.ipdRepo.createWard({
    clinicId: actor.clinicId,
    wardName: input.wardName,
    wardType: input.wardType,
    description: input.description ?? null,
    defaultBedRate: input.defaultBedRate,
    createdBy: actor.id,
  });
}

export async function createBedService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  if (actor.role !== "CLINIC_ADMIN") {
    throw new AppError("Only clinic administrators can create beds.", "FORBIDDEN", 403);
  }
  const input = bedCreateSchema.parse(rawInput);
  return deps.ipdRepo.createBed({
    clinicId: actor.clinicId,
    wardId: input.wardId,
    bedNumber: input.bedNumber,
    dailyRate: input.dailyRate ?? null,
    status: input.status,
    notes: input.notes ?? null,
  });
}

export async function createAdmissionService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
) {
  const input = admissionCreateSchema.parse(rawInput);
  const patient = await deps.patientRepo.findById(actor.clinicId, input.patientId);
  if (!patient) {
    throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  }
  assertCanAccessPatient(actor, patient, "view_clinical", deps.adminAccessPolicy);

  return deps.ipdRepo.createAdmission({
    clinicId: actor.clinicId,
    patientId: patient.id,
    admittingDoctorId: input.admittingDoctorId ?? actor.id,
    wardId: input.wardId,
    bedId: input.bedId,
    admissionType: input.admissionType,
    admittedAt: input.admittedAt ? new Date(input.admittedAt) : new Date(),
    admissionReason: input.admissionReason,
    provisionalDiagnosis: input.provisionalDiagnosis ?? null,
    initialObservations: input.initialObservations ?? null,
    createdBy: actor.id,
  });
}

export async function updateAdmissionStatusService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  const { admission } = await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = admissionStatusUpdateSchema.parse(rawInput);
  if (!canTransitionAdmissionStatus(admission.status, input.status)) {
    throw new AppError(
      `Cannot transition admission from ${admission.status} to ${input.status}.`,
      "INVALID_STATUS_TRANSITION",
      400,
    );
  }
  return deps.ipdRepo.updateAdmissionStatus(
    actor.clinicId,
    admissionId,
    input.status,
    input.cancellationReason,
  );
}

export async function createObservationService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  const { admission } = await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = observationCreateSchema.parse(rawInput);
  return deps.ipdRepo.createObservation({
    clinicId: actor.clinicId,
    admissionId: admission.id,
    patientId: admission.patientId,
    observedAt: input.observedAt ? new Date(input.observedAt) : new Date(),
    bpSystolic: input.bpSystolic ?? null,
    bpDiastolic: input.bpDiastolic ?? null,
    pulseRate: input.pulseRate ?? null,
    temperatureC: input.temperatureC ?? null,
    respiratoryRate: input.respiratoryRate ?? null,
    spo2: input.spo2 ?? null,
    heightCm: input.heightCm ?? null,
    weightKg: input.weightKg ?? null,
    bloodGlucoseMgDl: input.bloodGlucoseMgDl ?? null,
    observations: input.observations ?? null,
    recordedBy: actor.id,
  });
}

export async function createProgressNoteService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  const { admission } = await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = progressNoteCreateSchema.parse(rawInput);
  return deps.ipdRepo.createNote({
    clinicId: actor.clinicId,
    admissionId: admission.id,
    patientId: admission.patientId,
    noteType: input.noteType,
    noteText: input.noteText,
    clinicalInstructions: input.clinicalInstructions ?? null,
    status: input.status,
    authorId: actor.id,
    recordedAt: input.recordedAt ? new Date(input.recordedAt) : new Date(),
  });
}

export async function amendProgressNoteService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = progressNoteAmendSchema.parse(rawInput);
  const updated = await deps.ipdRepo.amendNote({
    clinicId: actor.clinicId,
    noteId: input.noteId,
    noteText: input.noteText,
    clinicalInstructions: input.clinicalInstructions ?? null,
    reason: input.reason,
    editedBy: actor.id,
  });
  if (!updated) throw new AppError("Note not found.", "NOTE_NOT_FOUND", 404);
  return updated;
}

export async function createMedicineOrderService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  const { admission } = await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = medicineOrderCreateSchema.parse(rawInput);
  return deps.ipdRepo.createMedicineOrder({
    clinicId: actor.clinicId,
    admissionId: admission.id,
    patientId: admission.patientId,
    medicineId: input.medicineId,
    medicineNameSnapshot: input.medicineNameSnapshot,
    strengthSnapshot: input.strengthSnapshot ?? null,
    dosageFormSnapshot: input.dosageFormSnapshot,
    dose: input.dose,
    route: input.route,
    frequencyType: input.frequencyType,
    intervalHours: input.intervalHours ?? null,
    scheduledTimes: input.scheduledTimes,
    startAt: input.startAt ? new Date(input.startAt) : new Date(),
    endAt: input.endAt ? new Date(input.endAt) : null,
    durationText: input.durationText ?? null,
    mealTiming: input.mealTiming ?? null,
    specialInstructions: input.specialInstructions ?? null,
    prescribingDoctorId: actor.id,
    status: input.status,
  });
}

export async function updateMedicineOrderService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  orderId: string,
  rawInput: unknown,
) {
  const order = await deps.ipdRepo.findMedicineOrderById(actor.clinicId, orderId);
  if (!order) throw new AppError("Medicine order not found.", "ORDER_NOT_FOUND", 404);
  await assertAdmissionAccess(deps, actor, order.admissionId, "manage_notes");
  const input = medicineOrderUpdateSchema.parse(rawInput);
  if (input.status === "DISCONTINUED") {
    if (!input.discontinuationReason || input.discontinuationReason.trim().length < 3) {
      throw new AppError(
        "Discontinuation reason is required.",
        "REASON_REQUIRED",
        400,
      );
    }
    return deps.ipdRepo.discontinueMedicineOrder({
      clinicId: actor.clinicId,
      orderId,
      reason: input.discontinuationReason.trim(),
      discontinuedBy: actor.id,
    });
  }
  return order;
}

export async function recordAdministrationService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  orderId: string,
  rawInput: unknown,
) {
  const order = await deps.ipdRepo.findMedicineOrderById(actor.clinicId, orderId);
  if (!order) throw new AppError("Medicine order not found.", "ORDER_NOT_FOUND", 404);
  if (order.status === "DISCONTINUED") {
    throw new AppError(
      "Cannot administer a discontinued medicine order.",
      "ORDER_DISCONTINUED",
      400,
    );
  }
  await assertAdmissionAccess(deps, actor, order.admissionId, "manage_notes");
  const input = marRecordSchema.parse(rawInput);
  return deps.ipdRepo.recordAdministration({
    clinicId: actor.clinicId,
    scheduleId: input.scheduleId ?? null,
    orderId: order.id,
    admissionId: order.admissionId,
    patientId: order.patientId,
    scheduledAt: new Date(input.scheduledAt),
    administeredAt:
      input.status === "ADMINISTERED"
        ? input.administeredAt
          ? new Date(input.administeredAt)
          : new Date()
        : null,
    doseAdministered: input.doseAdministered,
    route: input.route,
    status: input.status,
    reason: input.reason ?? null,
    notes: input.notes ?? null,
    supplySource: input.supplySource,
    stockBatchId: input.stockBatchId ?? null,
    stockMovementId: null,
    administeredBy: actor.id,
  });
}

export async function createTransferService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = transferCreateSchema.parse(rawInput);
  return deps.ipdRepo.createTransfer({
    clinicId: actor.clinicId,
    admissionId,
    toWardId: input.toWardId,
    toBedId: input.toBedId,
    transferredAt: input.transferredAt ? new Date(input.transferredAt) : new Date(),
    reason: input.reason,
    transferredBy: actor.id,
  });
}

export async function dischargeAdmissionService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  const { admission } = await assertAdmissionAccess(deps, actor, admissionId, "manage_notes");
  const input = dischargeCreateSchema.parse(rawInput);
  const charges = await deps.ipdRepo.listCharges(actor.clinicId, admissionId);
  const outstandingPaise = sumIpdChargesPaise(
    charges.filter((c) => !c.invoiceId),
  );
  return deps.ipdRepo.createOrAmendDischarge({
    clinicId: actor.clinicId,
    admissionId: admission.id,
    patientId: admission.patientId,
    dischargedAt: input.dischargedAt ? new Date(input.dischargedAt) : new Date(),
    dischargeStatus: input.dischargeStatus,
    finalDiagnosis: input.finalDiagnosis,
    summaryText: input.summaryText,
    treatmentProvided: input.treatmentProvided ?? null,
    proceduresText: input.proceduresText ?? null,
    dischargeMedicines: input.dischargeMedicines ?? null,
    followUpInstructions: input.followUpInstructions ?? null,
    languageCode: input.languageCode,
    dischargingDoctorId: actor.id,
    outstandingBalance: paiseToRupees(outstandingPaise),
    amendmentReason: input.amendmentReason,
  });
}

export async function createIpdChargeService(
  deps: IpdServiceDependencies,
  actor: AuthenticatedActor,
  admissionId: string,
  rawInput: unknown,
) {
  const { admission } = await assertAdmissionAccess(
    deps,
    actor,
    admissionId,
    "view_demographics",
  );
  const input = ipdChargeCreateSchema.parse(rawInput);
  const lineTotal = calculateIpdChargeLineTotal(
    input.quantity,
    input.unitPrice,
    input.discountAmount,
  );
  const idempotencyKey =
    input.idempotencyKey ??
    (input.categoryCode === "BED"
      ? buildDailyBedChargeKey(admissionId, input.chargeDate)
      : null);

  return deps.ipdRepo.createCharge({
    clinicId: actor.clinicId,
    admissionId: admission.id,
    patientId: admission.patientId,
    categoryCode: input.categoryCode,
    chargeDate: input.chargeDate,
    description: input.description,
    quantity: input.quantity,
    unitPrice: input.unitPrice,
    discountAmount: input.discountAmount,
    lineTotal,
    idempotencyKey,
    createdBy: actor.id,
  });
}
