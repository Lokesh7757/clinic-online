export type WardType =
  | "GENERAL"
  | "SEMI_PRIVATE"
  | "PRIVATE"
  | "ICU"
  | "OBSERVATION"
  | "ISOLATION"
  | "OTHER";

export type BedStatus = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "INACTIVE";

export type AdmissionType = "PLANNED" | "EMERGENCY";

export type AdmissionStatus =
  | "ADMITTED"
  | "UNDER_TREATMENT"
  | "READY_FOR_DISCHARGE"
  | "DISCHARGED"
  | "CANCELLED";

export type IpdNoteType = "DOCTOR_PROGRESS" | "NURSING" | "OBSERVATION";

export type OrderFrequencyType =
  | "QD"
  | "BID"
  | "TID"
  | "QID"
  | "EVERY_N_HOURS"
  | "PRN"
  | "ONCE";

export type MedicineOrderStatus = "DRAFT" | "ACTIVE" | "DISCONTINUED" | "COMPLETED";

export type MarStatus =
  | "SCHEDULED"
  | "ADMINISTERED"
  | "MISSED"
  | "HELD"
  | "REFUSED"
  | "CANCELLED";

export type DischargeStatus =
  | "RECOVERED"
  | "IMPROVED"
  | "REFERRED"
  | "LAMA"
  | "EXPIRED";

export type IpdChargeCategoryCode =
  | "ADMISSION"
  | "BED"
  | "NURSING"
  | "DOCTOR_VISIT"
  | "PROCEDURE"
  | "INVESTIGATION"
  | "MEDICINE"
  | "OTHER";

export interface IpdWardRecord {
  id: string;
  clinicId: string;
  wardName: string;
  wardType: WardType;
  description: string | null;
  defaultBedRate: number;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpdBedRecord {
  id: string;
  clinicId: string;
  wardId: string;
  wardName?: string;
  bedNumber: string;
  dailyRate: number | null;
  status: BedStatus;
  isActive: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpdAdmissionRecord {
  id: string;
  clinicId: string;
  admissionNumber: string;
  patientId: string;
  patientName?: string;
  admittingDoctorId: string;
  admittingDoctorName?: string;
  currentWardId: string;
  wardName?: string;
  currentBedId: string;
  bedNumber?: string;
  admissionType: AdmissionType;
  status: AdmissionStatus;
  admittedAt: Date;
  dischargedAt: Date | null;
  admissionReason: string;
  provisionalDiagnosis: string | null;
  initialObservations: string | null;
  cancellationReason: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpdObservationRecord {
  id: string;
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
  createdAt: Date;
}

export interface IpdProgressNoteRecord {
  id: string;
  clinicId: string;
  admissionId: string;
  patientId: string;
  noteType: IpdNoteType;
  noteText: string;
  clinicalInstructions: string | null;
  status: "DRAFT" | "COMPLETED";
  version: number;
  authorId: string;
  recordedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpdMedicineOrderRecord {
  id: string;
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
  status: MedicineOrderStatus;
  discontinuationReason: string | null;
  discontinuedAt: Date | null;
  discontinuedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpdMedicationAdministrationRecord {
  id: string;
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
  createdAt: Date;
}

export interface IpdTransferRecord {
  id: string;
  clinicId: string;
  admissionId: string;
  fromWardId: string;
  fromBedId: string;
  toWardId: string;
  toBedId: string;
  transferredAt: Date;
  reason: string;
  transferredBy: string;
  createdAt: Date;
}

export interface IpdDischargeSummaryRecord {
  id: string;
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
  version: number;
  amendmentReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpdChargeRecord {
  id: string;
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
  invoiceId: string | null;
  createdBy: string;
  createdAt: Date;
}

export interface IpdDashboardSummary {
  currentAdmissions: number;
  availableBeds: number;
  occupiedBeds: number;
  admissionsToday: number;
  dischargesToday: number;
  pendingDischarges: number;
  scheduledDosesToday: number;
  missedDosesToday: number;
  outstandingBalance: number;
}
