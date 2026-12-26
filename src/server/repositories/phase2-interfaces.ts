import type {
  CompanyRecord,
  ConsultationRecord,
  DashboardSummary,
  DiseaseRecord,
  DispensingRecord,
  DosageForm,
  FulfillmentType,
  InvoiceRecord,
  MedicineRecord,
  PaymentMethod,
  PaymentRecord,
  PrescriptionRecord,
  StockBatchRecord,
  StockMovementRecord,
  StockMovementType,
  SymptomRecord,
  VisitRecord,
  VisitStatus,
  VisitType,
  VitalsRecord,
} from "@/types/phase2";

export interface MasterRepository {
  listCompanies(clinicId: string, q?: string, activeOnly?: boolean): Promise<CompanyRecord[]>;
  findCompanyById(clinicId: string, id: string): Promise<CompanyRecord | null>;
  createCompany(clinicId: string, userId: string, data: { companyName: string; description?: string; contactNumber?: string; address?: string }): Promise<CompanyRecord>;
  updateCompany(clinicId: string, id: string, data: { companyName: string; description?: string; contactNumber?: string; address?: string; isActive?: boolean }): Promise<CompanyRecord | null>;

  listMedicines(clinicId: string, filter: { q?: string; companyId?: string; dosageForm?: DosageForm; activeOnly?: boolean }): Promise<MedicineRecord[]>;
  findMedicineById(clinicId: string, id: string): Promise<MedicineRecord | null>;
  createMedicine(clinicId: string, userId: string, data: { companyId: string; medicineName: string; genericName?: string; strength?: string; dosageForm: DosageForm; description?: string; lowStockThreshold: number }): Promise<MedicineRecord>;
  updateMedicine(clinicId: string, id: string, data: { companyId: string; medicineName: string; genericName?: string; strength?: string; dosageForm: DosageForm; description?: string; lowStockThreshold: number; isActive?: boolean }): Promise<MedicineRecord | null>;

  listDiseases(clinicId: string, q?: string, activeOnly?: boolean): Promise<DiseaseRecord[]>;
  createDisease(clinicId: string, userId: string, data: { diseaseName: string; code?: string; description?: string }): Promise<DiseaseRecord>;
  setDiseaseActive(clinicId: string, id: string, isActive: boolean): Promise<DiseaseRecord | null>;

  listSymptoms(clinicId: string, q?: string, activeOnly?: boolean): Promise<SymptomRecord[]>;
  createSymptom(clinicId: string, userId: string, data: { symptomName: string; description?: string }): Promise<SymptomRecord>;
  setSymptomActive(clinicId: string, id: string, isActive: boolean): Promise<SymptomRecord | null>;
}

export interface OpdRepository {
  createVisitWithAtomicToken(input: {
    clinicId: string;
    patientId: string;
    doctorId: string;
    businessDate: string;
    visitType: VisitType;
    chiefComplaint?: string;
    createdBy: string;
  }): Promise<VisitRecord>;
  listVisits(clinicId: string, filter: { businessDate?: string; doctorId?: string; status?: VisitStatus }): Promise<VisitRecord[]>;
  findVisitById(clinicId: string, visitId: string): Promise<VisitRecord | null>;
  updateVisitStatus(clinicId: string, visitId: string, status: VisitStatus, cancellationReason?: string): Promise<VisitRecord | null>;
}

export interface ConsultationRepository {
  findByVisitId(clinicId: string, visitId: string): Promise<ConsultationRecord | null>;
  findById(clinicId: string, id: string): Promise<ConsultationRecord | null>;
  listByPatient(clinicId: string, patientId: string): Promise<ConsultationRecord[]>;
  upsertConsultation(input: {
    clinicId: string;
    visitId: string;
    patientId: string;
    doctorId: string;
    chiefComplaints?: string;
    historyOfPresentIllness?: string;
    medicalHistoryNotes?: string;
    examinationFindings?: string;
    clinicalAssessment?: string;
    diagnosis?: string;
    treatmentPlan?: string;
    followUpDate?: string;
    symptomIds: string[];
    diseaseIds: string[];
    complete: boolean;
    editedBy: string;
    amendmentReason?: string;
  }): Promise<ConsultationRecord>;
  addVitals(input: {
    clinicId: string;
    patientId: string;
    visitId: string;
    consultationId: string | null;
    bpSystolic?: number;
    bpDiastolic?: number;
    pulseRate?: number;
    temperatureC?: number;
    weightKg?: number;
    heightCm?: number;
    spo2?: number;
    respiratoryRate?: number;
    notes?: string;
    recordedBy: string;
  }): Promise<VitalsRecord>;
  listVitalsByPatient(clinicId: string, patientId: string): Promise<VitalsRecord[]>;
}

export interface PrescriptionRepository {
  create(input: {
    clinicId: string;
    patientId: string;
    visitId: string;
    consultationId: string;
    doctorId: string;
    diagnosisReference?: string;
    generalInstructions?: string;
    followUpDate?: string;
    fulfillmentType: FulfillmentType;
    finalize: boolean;
    items: Array<{
      medicineId?: string;
      medicineNameSnapshot: string;
      strengthSnapshot?: string;
      dosageFormSnapshot: DosageForm;
      dose: string;
      route?: string;
      frequency: string;
      duration: string;
      quantity: number;
      mealTiming: string;
      timeOfDay?: string;
      specialInstructions?: string;
    }>;
  }): Promise<PrescriptionRecord>;
  findById(clinicId: string, id: string): Promise<PrescriptionRecord | null>;
  listByPatient(clinicId: string, patientId: string): Promise<PrescriptionRecord[]>;
  finalize(clinicId: string, id: string): Promise<PrescriptionRecord | null>;
}

export interface InventoryRepository {
  listBatches(clinicId: string, filter: { medicineId?: string; q?: string; expiryFilter?: "all" | "expired" | "near_expiry" | "low_stock" }): Promise<StockBatchRecord[]>;
  findBatchById(clinicId: string, batchId: string): Promise<StockBatchRecord | null>;
  addBatch(input: {
    clinicId: string;
    medicineId: string;
    batchNumber: string;
    manufacturingDate?: string;
    expiryDate: string;
    purchasePrice: number;
    sellingPrice: number;
    initialQuantity: number;
    supplier?: string;
    receivedDate: string;
    createdBy: string;
  }): Promise<StockBatchRecord>;
  adjustStock(input: {
    clinicId: string;
    batchId: string;
    movementType: Extract<StockMovementType, "ADJUSTMENT_IN" | "ADJUSTMENT_OUT" | "EXPIRY_WRITEOFF">;
    quantity: number;
    reason: string;
    createdBy: string;
  }): Promise<StockBatchRecord>;
  listMovements(clinicId: string, limit?: number): Promise<StockMovementRecord[]>;
  dispenseInTransaction(input: {
    clinicId: string;
    patientId: string;
    visitId: string;
    prescriptionId: string;
    fulfillmentType: "IN_CLINIC" | "EXTERNAL";
    dispensedBy: string;
    businessDate: string;
    items: Array<{
      prescriptionItemId: string;
      medicineId: string;
      batchId: string;
      quantityDispensed: number;
    }>;
  }): Promise<DispensingRecord>;
}

export interface BillingRepository {
  createInvoice(input: {
    clinicId: string;
    patientId: string;
    visitId: string;
    consultationFee: number;
    medicineAmount: number;
    discountAmount: number;
    taxAmount: number;
    totalAmount: number;
    outstandingAmount: number;
    createdBy: string;
    lines: Array<{
      medicineId?: string;
      description: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }>;
  }): Promise<InvoiceRecord>;
  listInvoices(clinicId: string, ownerDoctorId?: string): Promise<InvoiceRecord[]>;
  findInvoiceById(clinicId: string, invoiceId: string): Promise<InvoiceRecord | null>;
  recordPayment(input: {
    clinicId: string;
    invoiceId: string;
    patientId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionReference?: string;
    recordedBy: string;
  }): Promise<PaymentRecord>;
  getDashboardSummary(clinicId: string, businessDate: string, ownerDoctorId?: string): Promise<DashboardSummary>;
}
