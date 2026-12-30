export type DosageForm =
  | "TABLET"
  | "CAPSULE"
  | "SYRUP"
  | "INJECTION"
  | "DROPS"
  | "CREAM"
  | "OINTMENT"
  | "POWDER"
  | "OTHER";

export type VisitType = "NEW_CONSULTATION" | "FOLLOW_UP";
export type VisitStatus = "WAITING" | "IN_CONSULTATION" | "COMPLETED" | "CANCELLED";
export type ConsultationStatus = "DRAFT" | "COMPLETED";
export type PrescriptionStatus = "DRAFT" | "FINALIZED" | "CANCELLED";
export type FulfillmentType = "IN_CLINIC" | "EXTERNAL" | "MIXED";
export type MealTiming = "BEFORE_FOOD" | "AFTER_FOOD" | "WITH_FOOD" | "EMPTY_STOMACH" | "NOT_SPECIFIED";
export type StockMovementType =
  | "OPENING_STOCK"
  | "RECEIVED"
  | "DISPENSE"
  | "ADJUSTMENT_IN"
  | "ADJUSTMENT_OUT"
  | "EXPIRY_WRITEOFF";
export type InvoiceStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "VOID";
export type PaymentMethod = "CASH" | "UPI" | "OTHER";

export interface CompanyRecord {
  id: string;
  clinicId: string;
  companyName: string;
  description: string | null;
  contactNumber: string | null;
  address: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MedicineRecord {
  id: string;
  clinicId: string;
  companyId: string;
  companyName?: string;
  medicineName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: DosageForm;
  description: string | null;
  lowStockThreshold: number;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DiseaseRecord {
  id: string;
  clinicId: string;
  diseaseName: string;
  code: string | null;
  description: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SymptomRecord {
  id: string;
  clinicId: string;
  symptomName: string;
  description: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface VisitRecord {
  id: string;
  clinicId: string;
  patientId: string;
  patientName?: string;
  patientNumber?: string;
  doctorId: string;
  doctorName?: string;
  businessDate: string;
  tokenNumber: number;
  visitType: VisitType;
  visitStatus: VisitStatus;
  chiefComplaint: string | null;
  cancellationReason: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConsultationRecord {
  id: string;
  clinicId: string;
  visitId: string;
  patientId: string;
  doctorId: string;
  consultationDate: Date;
  chiefComplaints: string | null;
  historyOfPresentIllness: string | null;
  medicalHistoryNotes: string | null;
  examinationFindings: string | null;
  clinicalAssessment: string | null;
  diagnosis: string | null;
  treatmentPlan: string | null;
  followUpDate: string | null;
  status: ConsultationStatus;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  symptomIds?: string[];
  diseaseIds?: string[];
}

export interface VitalsRecord {
  id: string;
  clinicId: string;
  patientId: string;
  visitId: string;
  consultationId: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulseRate: number | null;
  temperatureC: number | null;
  weightKg: number | null;
  heightCm: number | null;
  spo2: number | null;
  respiratoryRate: number | null;
  notes: string | null;
  measuredAt: Date;
  recordedBy: string;
}

export interface PrescriptionItemRecord {
  id: string;
  prescriptionId: string;
  medicineId: string | null;
  medicineNameSnapshot: string;
  strengthSnapshot: string | null;
  dosageFormSnapshot: DosageForm;
  dose: string;
  route: string | null;
  frequency: string;
  duration: string;
  quantity: number;
  mealTiming: MealTiming;
  timeOfDay: string | null;
  specialInstructions: string | null;
  sortOrder: number;
}

export interface PrescriptionRecord {
  id: string;
  clinicId: string;
  patientId: string;
  patientName?: string;
  visitId: string;
  consultationId: string;
  doctorId: string;
  doctorName?: string;
  prescriptionDate: Date;
  diagnosisReference: string | null;
  generalInstructions: string | null;
  followUpDate: string | null;
  fulfillmentType: FulfillmentType;
  languageCode: "en" | "hi" | "mr" | "kn";
  status: PrescriptionStatus;
  finalizedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  items: PrescriptionItemRecord[];
}

export interface StockBatchRecord {
  id: string;
  clinicId: string;
  medicineId: string;
  medicineName?: string;
  batchNumber: string;
  manufacturingDate: string | null;
  expiryDate: string;
  purchasePrice: number;
  sellingPrice: number;
  initialQuantity: number;
  availableQuantity: number;
  supplier: string | null;
  receivedDate: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface StockMovementRecord {
  id: string;
  clinicId: string;
  medicineId: string;
  medicineName?: string;
  batchId: string;
  batchNumber?: string;
  movementType: StockMovementType;
  quantityDelta: number;
  referenceType: string | null;
  referenceId: string | null;
  reason: string;
  createdBy: string;
  createdAt: Date;
}

export interface DispensingRecord {
  id: string;
  clinicId: string;
  patientId: string;
  visitId: string;
  prescriptionId: string;
  fulfillmentType: "IN_CLINIC" | "EXTERNAL";
  dispensedBy: string;
  dispensedAt: Date;
  items: Array<{
    id: string;
    prescriptionItemId: string;
    medicineId: string;
    batchId: string;
    quantityDispensed: number;
    unitSellingPrice: number;
  }>;
}

export interface InvoiceLineRecord {
  id: string;
  invoiceId: string;
  medicineId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PaymentRecord {
  id: string;
  clinicId: string;
  invoiceId: string;
  patientId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string | null;
  paymentDate: Date;
  recordedBy: string;
}

export interface InvoiceRecord {
  id: string;
  clinicId: string;
  patientId: string;
  patientName?: string;
  visitId: string;
  invoiceNumber: string;
  consultationFee: number;
  medicineAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: InvoiceStatus;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  lines: InvoiceLineRecord[];
  payments?: PaymentRecord[];
}

export interface DashboardSummary {
  businessDate: string;
  todayVisits: number;
  waiting: number;
  inConsultation: number;
  completed: number;
  todayCollection: number;
  pendingInvoicesCount: number;
  pendingAmount: number;
  lowStockCount: number;
  nearExpiryCount: number;
  recentVisits: VisitRecord[];
}
