import type {
  AdmissionStatus,
  AdmissionType,
  BedStatus,
  DischargeStatus,
  IpdAdmissionRecord,
  IpdBedRecord,
  IpdChargeCategoryCode,
  IpdChargeRecord,
  IpdDashboardSummary,
  IpdDischargeSummaryRecord,
  IpdMedicationAdministrationRecord,
  IpdMedicineOrderRecord,
  IpdNoteType,
  IpdObservationRecord,
  IpdProgressNoteRecord,
  IpdTransferRecord,
  IpdWardRecord,
  MarStatus,
  OrderFrequencyType,
  WardType,
} from "@/modules/ipd/types";

export interface IpdRepository {
  listWards(clinicId: string): Promise<IpdWardRecord[]>;
  createWard(input: {
    clinicId: string;
    wardName: string;
    wardType: WardType;
    description: string | null;
    defaultBedRate: number;
    createdBy: string;
  }): Promise<IpdWardRecord>;

  listBeds(clinicId: string, wardId?: string): Promise<IpdBedRecord[]>;
  createBed(input: {
    clinicId: string;
    wardId: string;
    bedNumber: string;
    dailyRate: number | null;
    status: BedStatus;
    notes: string | null;
  }): Promise<IpdBedRecord>;

  listAdmissions(
    clinicId: string,
    filter?: { status?: AdmissionStatus; doctorId?: string },
  ): Promise<IpdAdmissionRecord[]>;
  findAdmissionById(
    clinicId: string,
    admissionId: string,
  ): Promise<IpdAdmissionRecord | null>;
  createAdmission(input: {
    clinicId: string;
    patientId: string;
    admittingDoctorId: string;
    wardId: string;
    bedId: string;
    admissionType: AdmissionType;
    admittedAt: Date;
    admissionReason: string;
    provisionalDiagnosis: string | null;
    initialObservations: string | null;
    createdBy: string;
  }): Promise<IpdAdmissionRecord>;
  updateAdmissionStatus(
    clinicId: string,
    admissionId: string,
    status: AdmissionStatus,
    cancellationReason?: string,
  ): Promise<IpdAdmissionRecord | null>;

  listObservations(clinicId: string, admissionId: string): Promise<IpdObservationRecord[]>;
  createObservation(input: {
    clinicId: string;
    admissionId: string;
    patientId: string;
    observedAt: Date;
    bpSystolic: number | null;
    bpDiastolic: number | null;
    pulseRate: number | null;
    temperatureC: number | null;
    respiratoryRate: number | null;
    spo2: number | null;
    heightCm: number | null;
    weightKg: number | null;
    bloodGlucoseMgDl: number | null;
    observations: string | null;
    recordedBy: string;
  }): Promise<IpdObservationRecord>;

  listNotes(clinicId: string, admissionId: string): Promise<IpdProgressNoteRecord[]>;
  createNote(input: {
    clinicId: string;
    admissionId: string;
    patientId: string;
    noteType: IpdNoteType;
    noteText: string;
    clinicalInstructions: string | null;
    status: "DRAFT" | "COMPLETED";
    authorId: string;
    recordedAt: Date;
  }): Promise<IpdProgressNoteRecord>;
  amendNote(input: {
    clinicId: string;
    noteId: string;
    noteText: string;
    clinicalInstructions: string | null;
    reason: string;
    editedBy: string;
  }): Promise<IpdProgressNoteRecord | null>;

  listMedicineOrders(
    clinicId: string,
    admissionId?: string,
  ): Promise<IpdMedicineOrderRecord[]>;
  findMedicineOrderById(
    clinicId: string,
    orderId: string,
  ): Promise<IpdMedicineOrderRecord | null>;
  createMedicineOrder(input: {
    clinicId: string;
    admissionId: string;
    patientId: string;
    medicineId: string;
    medicineNameSnapshot: string;
    strengthSnapshot: string | null;
    dosageFormSnapshot: string;
    dose: string;
    route: string;
    frequencyType: OrderFrequencyType;
    intervalHours: number | null;
    scheduledTimes: string[];
    startAt: Date;
    endAt: Date | null;
    durationText: string | null;
    mealTiming: string | null;
    specialInstructions: string | null;
    prescribingDoctorId: string;
    status: "DRAFT" | "ACTIVE";
  }): Promise<IpdMedicineOrderRecord>;
  discontinueMedicineOrder(input: {
    clinicId: string;
    orderId: string;
    reason: string;
    discontinuedBy: string;
  }): Promise<IpdMedicineOrderRecord | null>;

  listAdministrations(
    clinicId: string,
    filter?: { orderId?: string; admissionId?: string },
  ): Promise<IpdMedicationAdministrationRecord[]>;
  recordAdministration(input: {
    clinicId: string;
    scheduleId: string | null;
    orderId: string;
    admissionId: string;
    patientId: string;
    scheduledAt: Date;
    administeredAt: Date | null;
    doseAdministered: string;
    route: string;
    status: MarStatus;
    reason: string | null;
    notes: string | null;
    supplySource: "IN_CLINIC" | "EXTERNAL";
    stockBatchId: string | null;
    stockMovementId: string | null;
    administeredBy: string;
  }): Promise<IpdMedicationAdministrationRecord>;

  listTransfers(clinicId: string, admissionId?: string): Promise<IpdTransferRecord[]>;
  createTransfer(input: {
    clinicId: string;
    admissionId: string;
    toWardId: string;
    toBedId: string;
    transferredAt: Date;
    reason: string;
    transferredBy: string;
  }): Promise<IpdTransferRecord>;

  getDischargeSummary(
    clinicId: string,
    admissionId: string,
  ): Promise<IpdDischargeSummaryRecord | null>;
  createOrAmendDischarge(input: {
    clinicId: string;
    admissionId: string;
    patientId: string;
    dischargedAt: Date;
    dischargeStatus: DischargeStatus;
    finalDiagnosis: string;
    summaryText: string;
    treatmentProvided: string | null;
    proceduresText: string | null;
    dischargeMedicines: string | null;
    followUpInstructions: string | null;
    languageCode: "en" | "hi" | "mr" | "kn";
    dischargingDoctorId: string;
    outstandingBalance: number;
    amendmentReason?: string;
  }): Promise<IpdDischargeSummaryRecord>;

  listCharges(clinicId: string, admissionId?: string): Promise<IpdChargeRecord[]>;
  createCharge(input: {
    clinicId: string;
    admissionId: string;
    patientId: string;
    categoryCode: IpdChargeCategoryCode;
    chargeDate: string;
    description: string;
    quantity: number;
    unitPrice: number;
    discountAmount: number;
    lineTotal: number;
    idempotencyKey: string | null;
    createdBy: string;
  }): Promise<IpdChargeRecord>;

  getDashboardSummary(
    clinicId: string,
    doctorId?: string,
  ): Promise<IpdDashboardSummary>;
}
