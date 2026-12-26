import { getSqlPool, sql, withSqlTransaction } from "@/lib/db/sqlserver";
import { AppError } from "@/lib/errors";
import { paiseToRupees, rupeesToPaise } from "@/lib/money-decimal";
import type {
  CompanyRecord,
  ConsultationRecord,
  DashboardSummary,
  DiseaseRecord,
  DispensingRecord,
  DosageForm,
  FulfillmentType,
  InvoiceLineRecord,
  InvoiceRecord,
  MedicineRecord,
  PaymentMethod,
  PaymentRecord,
  PrescriptionItemRecord,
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
import type {
  BillingRepository,
  ConsultationRepository,
  InventoryRepository,
  MasterRepository,
  OpdRepository,
  PrescriptionRepository,
} from "@/server/repositories/phase2-interfaces";

const dStr = (v: unknown): string | null => (v ? new Date(v as string | Date).toISOString().slice(0, 10) : null);

function mapCompany(r: Record<string, unknown>): CompanyRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    companyName: String(r.CompanyName),
    description: r.Description ? String(r.Description) : null,
    contactNumber: r.ContactNumber ? String(r.ContactNumber) : null,
    address: r.Address ? String(r.Address) : null,
    isActive: Boolean(r.IsActive),
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapMedicine(r: Record<string, unknown>): MedicineRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    companyId: String(r.CompanyId),
    companyName: r.CompanyName ? String(r.CompanyName) : undefined,
    medicineName: String(r.MedicineName),
    genericName: r.GenericName ? String(r.GenericName) : null,
    strength: r.Strength ? String(r.Strength) : null,
    dosageForm: r.DosageForm as DosageForm,
    description: r.Description ? String(r.Description) : null,
    lowStockThreshold: Number(r.LowStockThreshold ?? 10),
    isActive: Boolean(r.IsActive),
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapDisease(r: Record<string, unknown>): DiseaseRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    diseaseName: String(r.DiseaseName),
    code: r.Code ? String(r.Code) : null,
    description: r.Description ? String(r.Description) : null,
    isActive: Boolean(r.IsActive),
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapSymptom(r: Record<string, unknown>): SymptomRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    symptomName: String(r.SymptomName),
    description: r.Description ? String(r.Description) : null,
    isActive: Boolean(r.IsActive),
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapVisit(r: Record<string, unknown>): VisitRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    patientId: String(r.PatientId),
    patientName: r.PatientName ? String(r.PatientName) : undefined,
    patientNumber: r.PatientNumber ? String(r.PatientNumber) : undefined,
    doctorId: String(r.DoctorId),
    doctorName: r.DoctorName ? String(r.DoctorName) : undefined,
    businessDate: dStr(r.BusinessDate) ?? "",
    tokenNumber: Number(r.TokenNumber),
    visitType: r.VisitType as VisitType,
    visitStatus: r.VisitStatus as VisitStatus,
    chiefComplaint: r.ChiefComplaint ? String(r.ChiefComplaint) : null,
    cancellationReason: r.CancellationReason ? String(r.CancellationReason) : null,
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapConsultation(r: Record<string, unknown>): ConsultationRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    visitId: String(r.VisitId),
    patientId: String(r.PatientId),
    doctorId: String(r.DoctorId),
    consultationDate: new Date(r.ConsultationDate as string | Date),
    chiefComplaints: r.ChiefComplaints ? String(r.ChiefComplaints) : null,
    historyOfPresentIllness: r.HistoryOfPresentIllness ? String(r.HistoryOfPresentIllness) : null,
    medicalHistoryNotes: r.MedicalHistoryNotes ? String(r.MedicalHistoryNotes) : null,
    examinationFindings: r.ExaminationFindings ? String(r.ExaminationFindings) : null,
    clinicalAssessment: r.ClinicalAssessment ? String(r.ClinicalAssessment) : null,
    diagnosis: r.Diagnosis ? String(r.Diagnosis) : null,
    treatmentPlan: r.TreatmentPlan ? String(r.TreatmentPlan) : null,
    followUpDate: dStr(r.FollowUpDate),
    status: r.Status as ConsultationRecord["status"],
    completedAt: r.CompletedAt ? new Date(r.CompletedAt as string | Date) : null,
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapVitals(r: Record<string, unknown>): VitalsRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    patientId: String(r.PatientId),
    visitId: String(r.VisitId),
    consultationId: r.ConsultationId ? String(r.ConsultationId) : null,
    bpSystolic: r.BpSystolic !== null && r.BpSystolic !== undefined ? Number(r.BpSystolic) : null,
    bpDiastolic: r.BpDiastolic !== null && r.BpDiastolic !== undefined ? Number(r.BpDiastolic) : null,
    pulseRate: r.PulseRate !== null && r.PulseRate !== undefined ? Number(r.PulseRate) : null,
    temperatureC: r.TemperatureC !== null && r.TemperatureC !== undefined ? Number(r.TemperatureC) : null,
    weightKg: r.WeightKg !== null && r.WeightKg !== undefined ? Number(r.WeightKg) : null,
    heightCm: r.HeightCm !== null && r.HeightCm !== undefined ? Number(r.HeightCm) : null,
    spo2: r.SpO2 !== null && r.SpO2 !== undefined ? Number(r.SpO2) : null,
    respiratoryRate: r.RespiratoryRate !== null && r.RespiratoryRate !== undefined ? Number(r.RespiratoryRate) : null,
    notes: r.Notes ? String(r.Notes) : null,
    measuredAt: new Date(r.MeasuredAt as string | Date),
    recordedBy: String(r.RecordedBy),
  };
}

function mapBatch(r: Record<string, unknown>): StockBatchRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    medicineId: String(r.MedicineId),
    medicineName: r.MedicineName ? String(r.MedicineName) : undefined,
    batchNumber: String(r.BatchNumber),
    manufacturingDate: dStr(r.ManufacturingDate),
    expiryDate: dStr(r.ExpiryDate) ?? "",
    purchasePrice: Number(r.PurchasePrice),
    sellingPrice: Number(r.SellingPrice),
    initialQuantity: Number(r.InitialQuantity),
    availableQuantity: Number(r.AvailableQuantity),
    supplier: r.Supplier ? String(r.Supplier) : null,
    receivedDate: dStr(r.ReceivedDate) ?? "",
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
  };
}

function mapInvoice(r: Record<string, unknown>, lines: InvoiceLineRecord[] = [], payments: PaymentRecord[] = []): InvoiceRecord {
  return {
    id: String(r.Id),
    clinicId: String(r.ClinicId),
    patientId: String(r.PatientId),
    patientName: r.PatientName ? String(r.PatientName) : undefined,
    visitId: String(r.VisitId),
    invoiceNumber: String(r.InvoiceNumber),
    consultationFee: Number(r.ConsultationFee),
    medicineAmount: Number(r.MedicineAmount),
    discountAmount: Number(r.DiscountAmount),
    taxAmount: Number(r.TaxAmount),
    totalAmount: Number(r.TotalAmount),
    paidAmount: Number(r.PaidAmount),
    outstandingAmount: Number(r.OutstandingAmount),
    status: r.Status as InvoiceRecord["status"],
    createdBy: String(r.CreatedBy),
    createdAt: new Date(r.CreatedAt as string | Date),
    updatedAt: new Date(r.UpdatedAt as string | Date),
    lines,
    payments,
  };
}

export class SqlServerMasterRepository implements MasterRepository {
  async listCompanies(clinicId: string, q?: string, activeOnly = false): Promise<CompanyRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const where = ["ClinicId = @ClinicId"];
    if (activeOnly) where.push("IsActive = 1");
    if (q?.trim()) {
      where.push("CompanyName LIKE @Q");
      req.input("Q", sql.NVarChar(160), `%${q.trim()}%`);
    }
    const res = await req.query(`SELECT * FROM dbo.Companies WHERE ${where.join(" AND ")} ORDER BY CompanyName`);
    return res.recordset.map(mapCompany);
  }

  async findCompanyById(clinicId: string, id: string): Promise<CompanyRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .query("SELECT * FROM dbo.Companies WHERE ClinicId = @ClinicId AND Id = @Id");
    return res.recordset[0] ? mapCompany(res.recordset[0]) : null;
  }

  async createCompany(clinicId: string, userId: string, data: { companyName: string; description?: string; contactNumber?: string; address?: string }): Promise<CompanyRecord> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("CompanyName", sql.NVarChar(160), data.companyName)
      .input("Description", sql.NVarChar(500), data.description ?? null)
      .input("ContactNumber", sql.NVarChar(30), data.contactNumber ?? null)
      .input("Address", sql.NVarChar(500), data.address ?? null)
      .input("CreatedBy", sql.UniqueIdentifier, userId)
      .query(`
        INSERT INTO dbo.Companies (ClinicId, CompanyName, Description, ContactNumber, Address, CreatedBy)
        OUTPUT INSERTED.* VALUES (@ClinicId, @CompanyName, @Description, @ContactNumber, @Address, @CreatedBy)
      `);
    return mapCompany(res.recordset[0]);
  }

  async updateCompany(clinicId: string, id: string, data: { companyName: string; description?: string; contactNumber?: string; address?: string; isActive?: boolean }): Promise<CompanyRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .input("CompanyName", sql.NVarChar(160), data.companyName)
      .input("Description", sql.NVarChar(500), data.description ?? null)
      .input("ContactNumber", sql.NVarChar(30), data.contactNumber ?? null)
      .input("Address", sql.NVarChar(500), data.address ?? null)
      .input("IsActive", sql.Bit, data.isActive === undefined ? null : (data.isActive ? 1 : 0))
      .query(`
        UPDATE dbo.Companies
        SET CompanyName = @CompanyName, Description = @Description, ContactNumber = @ContactNumber,
            Address = @Address, IsActive = COALESCE(@IsActive, IsActive), UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND Id = @Id
      `);
    return res.recordset[0] ? mapCompany(res.recordset[0]) : null;
  }

  async listMedicines(clinicId: string, filter: { q?: string; companyId?: string; dosageForm?: DosageForm; activeOnly?: boolean }): Promise<MedicineRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const where = ["m.ClinicId = @ClinicId"];
    if (filter.activeOnly) where.push("m.IsActive = 1");
    if (filter.companyId) {
      where.push("m.CompanyId = @CompanyId");
      req.input("CompanyId", sql.UniqueIdentifier, filter.companyId);
    }
    if (filter.dosageForm) {
      where.push("m.DosageForm = @DosageForm");
      req.input("DosageForm", sql.NVarChar(40), filter.dosageForm);
    }
    if (filter.q?.trim()) {
      where.push("(m.MedicineName LIKE @Q OR m.GenericName LIKE @Q)");
      req.input("Q", sql.NVarChar(160), `%${filter.q.trim()}%`);
    }
    const res = await req.query(`
      SELECT m.*, c.CompanyName
      FROM dbo.Medicines m
      INNER JOIN dbo.Companies c ON c.Id = m.CompanyId
      WHERE ${where.join(" AND ")}
      ORDER BY m.MedicineName
    `);
    return res.recordset.map(mapMedicine);
  }

  async findMedicineById(clinicId: string, id: string): Promise<MedicineRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .query(`
        SELECT m.*, c.CompanyName FROM dbo.Medicines m
        INNER JOIN dbo.Companies c ON c.Id = m.CompanyId
        WHERE m.ClinicId = @ClinicId AND m.Id = @Id
      `);
    return res.recordset[0] ? mapMedicine(res.recordset[0]) : null;
  }

  async createMedicine(clinicId: string, userId: string, data: { companyId: string; medicineName: string; genericName?: string; strength?: string; dosageForm: DosageForm; description?: string; lowStockThreshold: number }): Promise<MedicineRecord> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("CompanyId", sql.UniqueIdentifier, data.companyId)
      .input("MedicineName", sql.NVarChar(160), data.medicineName)
      .input("GenericName", sql.NVarChar(160), data.genericName ?? null)
      .input("Strength", sql.NVarChar(80), data.strength ?? null)
      .input("DosageForm", sql.NVarChar(40), data.dosageForm)
      .input("Description", sql.NVarChar(500), data.description ?? null)
      .input("LowStockThreshold", sql.Int, data.lowStockThreshold)
      .input("CreatedBy", sql.UniqueIdentifier, userId)
      .query(`
        INSERT INTO dbo.Medicines (ClinicId, CompanyId, MedicineName, GenericName, Strength, DosageForm, Description, LowStockThreshold, CreatedBy)
        OUTPUT INSERTED.*
        VALUES (@ClinicId, @CompanyId, @MedicineName, @GenericName, @Strength, @DosageForm, @Description, @LowStockThreshold, @CreatedBy)
      `);
    return mapMedicine(res.recordset[0]);
  }

  async updateMedicine(clinicId: string, id: string, data: { companyId: string; medicineName: string; genericName?: string; strength?: string; dosageForm: DosageForm; description?: string; lowStockThreshold: number; isActive?: boolean }): Promise<MedicineRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .input("CompanyId", sql.UniqueIdentifier, data.companyId)
      .input("MedicineName", sql.NVarChar(160), data.medicineName)
      .input("GenericName", sql.NVarChar(160), data.genericName ?? null)
      .input("Strength", sql.NVarChar(80), data.strength ?? null)
      .input("DosageForm", sql.NVarChar(40), data.dosageForm)
      .input("Description", sql.NVarChar(500), data.description ?? null)
      .input("LowStockThreshold", sql.Int, data.lowStockThreshold)
      .input("IsActive", sql.Bit, data.isActive === undefined ? null : (data.isActive ? 1 : 0))
      .query(`
        UPDATE dbo.Medicines
        SET CompanyId = @CompanyId, MedicineName = @MedicineName, GenericName = @GenericName,
            Strength = @Strength, DosageForm = @DosageForm, Description = @Description,
            LowStockThreshold = @LowStockThreshold, IsActive = COALESCE(@IsActive, IsActive),
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND Id = @Id
      `);
    return res.recordset[0] ? mapMedicine(res.recordset[0]) : null;
  }

  async listDiseases(clinicId: string, q?: string, activeOnly = false): Promise<DiseaseRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const where = ["ClinicId = @ClinicId"];
    if (activeOnly) where.push("IsActive = 1");
    if (q?.trim()) {
      where.push("(DiseaseName LIKE @Q OR Code LIKE @Q)");
      req.input("Q", sql.NVarChar(160), `%${q.trim()}%`);
    }
    const res = await req.query(`SELECT * FROM dbo.Diseases WHERE ${where.join(" AND ")} ORDER BY DiseaseName`);
    return res.recordset.map(mapDisease);
  }

  async createDisease(clinicId: string, userId: string, data: { diseaseName: string; code?: string; description?: string }): Promise<DiseaseRecord> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("DiseaseName", sql.NVarChar(160), data.diseaseName)
      .input("Code", sql.NVarChar(40), data.code ?? null)
      .input("Description", sql.NVarChar(500), data.description ?? null)
      .input("CreatedBy", sql.UniqueIdentifier, userId)
      .query(`
        INSERT INTO dbo.Diseases (ClinicId, DiseaseName, Code, Description, CreatedBy)
        OUTPUT INSERTED.* VALUES (@ClinicId, @DiseaseName, @Code, @Description, @CreatedBy)
      `);
    return mapDisease(res.recordset[0]);
  }

  async setDiseaseActive(clinicId: string, id: string, isActive: boolean): Promise<DiseaseRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .input("IsActive", sql.Bit, isActive ? 1 : 0)
      .query("UPDATE dbo.Diseases SET IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME() OUTPUT INSERTED.* WHERE ClinicId = @ClinicId AND Id = @Id");
    return res.recordset[0] ? mapDisease(res.recordset[0]) : null;
  }

  async listSymptoms(clinicId: string, q?: string, activeOnly = false): Promise<SymptomRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const where = ["ClinicId = @ClinicId"];
    if (activeOnly) where.push("IsActive = 1");
    if (q?.trim()) {
      where.push("SymptomName LIKE @Q");
      req.input("Q", sql.NVarChar(160), `%${q.trim()}%`);
    }
    const res = await req.query(`SELECT * FROM dbo.Symptoms WHERE ${where.join(" AND ")} ORDER BY SymptomName`);
    return res.recordset.map(mapSymptom);
  }

  async createSymptom(clinicId: string, userId: string, data: { symptomName: string; description?: string }): Promise<SymptomRecord> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("SymptomName", sql.NVarChar(160), data.symptomName)
      .input("Description", sql.NVarChar(500), data.description ?? null)
      .input("CreatedBy", sql.UniqueIdentifier, userId)
      .query(`
        INSERT INTO dbo.Symptoms (ClinicId, SymptomName, Description, CreatedBy)
        OUTPUT INSERTED.* VALUES (@ClinicId, @SymptomName, @Description, @CreatedBy)
      `);
    return mapSymptom(res.recordset[0]);
  }

  async setSymptomActive(clinicId: string, id: string, isActive: boolean): Promise<SymptomRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .input("IsActive", sql.Bit, isActive ? 1 : 0)
      .query("UPDATE dbo.Symptoms SET IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME() OUTPUT INSERTED.* WHERE ClinicId = @ClinicId AND Id = @Id");
    return res.recordset[0] ? mapSymptom(res.recordset[0]) : null;
  }
}

export class SqlServerOpdRepository implements OpdRepository {
  async createVisitWithAtomicToken(input: {
    clinicId: string;
    patientId: string;
    doctorId: string;
    businessDate: string;
    visitType: VisitType;
    chiefComplaint?: string;
    createdBy: string;
  }): Promise<VisitRecord> {
    return withSqlTransaction(async (tx) => {
      const tokenRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("DoctorId", sql.UniqueIdentifier, input.doctorId)
        .input("BusinessDate", sql.Date, new Date(input.businessDate))
        .query(`
          MERGE dbo.TokenCounters WITH (HOLDLOCK) AS target
          USING (SELECT @ClinicId AS ClinicId, @DoctorId AS DoctorId, @BusinessDate AS BusinessDate) AS source
          ON target.ClinicId = source.ClinicId AND target.DoctorId = source.DoctorId AND target.BusinessDate = source.BusinessDate
          WHEN MATCHED THEN UPDATE SET LastToken = target.LastToken + 1, UpdatedAt = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN INSERT (ClinicId, DoctorId, BusinessDate, LastToken) VALUES (@ClinicId, @DoctorId, @BusinessDate, 1)
          OUTPUT INSERTED.LastToken;
        `);
      const tokenNumber = Number(tokenRes.recordset[0].LastToken);

      const visitRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("PatientId", sql.UniqueIdentifier, input.patientId)
        .input("DoctorId", sql.UniqueIdentifier, input.doctorId)
        .input("BusinessDate", sql.Date, new Date(input.businessDate))
        .input("TokenNumber", sql.Int, tokenNumber)
        .input("VisitType", sql.NVarChar(24), input.visitType)
        .input("ChiefComplaint", sql.NVarChar(500), input.chiefComplaint ?? null)
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.Visits (ClinicId, PatientId, DoctorId, BusinessDate, TokenNumber, VisitType, ChiefComplaint, CreatedBy)
          OUTPUT INSERTED.*
          VALUES (@ClinicId, @PatientId, @DoctorId, @BusinessDate, @TokenNumber, @VisitType, @ChiefComplaint, @CreatedBy)
        `);
      return mapVisit(visitRes.recordset[0]);
    });
  }

  async listVisits(clinicId: string, filter: { businessDate?: string; doctorId?: string; status?: VisitStatus }): Promise<VisitRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const where = ["v.ClinicId = @ClinicId"];
    if (filter.businessDate) {
      where.push("v.BusinessDate = @BusinessDate");
      req.input("BusinessDate", sql.Date, new Date(filter.businessDate));
    }
    if (filter.doctorId) {
      where.push("v.DoctorId = @DoctorId");
      req.input("DoctorId", sql.UniqueIdentifier, filter.doctorId);
    }
    if (filter.status) {
      where.push("v.VisitStatus = @Status");
      req.input("Status", sql.NVarChar(24), filter.status);
    }
    const res = await req.query(`
      SELECT v.*, p.FullName AS PatientName, p.PatientNumber, u.FullName AS DoctorName
      FROM dbo.Visits v
      INNER JOIN dbo.Patients p ON p.Id = v.PatientId
      LEFT JOIN dbo.Users u ON u.Id = v.DoctorId
      WHERE ${where.join(" AND ")}
      ORDER BY v.BusinessDate DESC, v.TokenNumber ASC
    `);
    return res.recordset.map(mapVisit);
  }

  async findVisitById(clinicId: string, visitId: string): Promise<VisitRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, visitId)
      .query(`
        SELECT v.*, p.FullName AS PatientName, p.PatientNumber, u.FullName AS DoctorName
        FROM dbo.Visits v
        INNER JOIN dbo.Patients p ON p.Id = v.PatientId
        LEFT JOIN dbo.Users u ON u.Id = v.DoctorId
        WHERE v.ClinicId = @ClinicId AND v.Id = @Id
      `);
    return res.recordset[0] ? mapVisit(res.recordset[0]) : null;
  }

  async updateVisitStatus(clinicId: string, visitId: string, status: VisitStatus, cancellationReason?: string): Promise<VisitRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, visitId)
      .input("Status", sql.NVarChar(24), status)
      .input("CancellationReason", sql.NVarChar(500), cancellationReason ?? null)
      .query(`
        UPDATE dbo.Visits
        SET VisitStatus = @Status, CancellationReason = COALESCE(@CancellationReason, CancellationReason), UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND Id = @Id
      `);
    return res.recordset[0] ? mapVisit(res.recordset[0]) : null;
  }
}

export class SqlServerConsultationRepository implements ConsultationRepository {
  async findByVisitId(clinicId: string, visitId: string): Promise<ConsultationRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("VisitId", sql.UniqueIdentifier, visitId)
      .query("SELECT * FROM dbo.Consultations WHERE ClinicId = @ClinicId AND VisitId = @VisitId");
    return res.recordset[0] ? mapConsultation(res.recordset[0]) : null;
  }

  async findById(clinicId: string, id: string): Promise<ConsultationRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .query("SELECT * FROM dbo.Consultations WHERE ClinicId = @ClinicId AND Id = @Id");
    return res.recordset[0] ? mapConsultation(res.recordset[0]) : null;
  }

  async listByPatient(clinicId: string, patientId: string): Promise<ConsultationRecord[]> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .query("SELECT * FROM dbo.Consultations WHERE ClinicId = @ClinicId AND PatientId = @PatientId ORDER BY ConsultationDate DESC");
    return res.recordset.map(mapConsultation);
  }

  async upsertConsultation(input: Parameters<ConsultationRepository["upsertConsultation"]>[0]): Promise<ConsultationRecord> {
    return withSqlTransaction(async (tx) => {
      const existingRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("VisitId", sql.UniqueIdentifier, input.visitId)
        .query("SELECT * FROM dbo.Consultations WHERE ClinicId = @ClinicId AND VisitId = @VisitId");
      const existing = existingRes.recordset[0];

      if (existing && existing.Status === "COMPLETED") {
        if (!input.amendmentReason || input.amendmentReason.trim().length < 3) {
          throw new AppError("Completed consultations require an amendment reason to update.", "AMENDMENT_REASON_REQUIRED", 409);
        }
        await new sql.Request(tx)
          .input("ConsultationId", sql.UniqueIdentifier, existing.Id)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .input("EditedBy", sql.UniqueIdentifier, input.editedBy)
          .input("PreviousSnapshot", sql.NVarChar(sql.MAX), JSON.stringify(existing))
          .input("Reason", sql.NVarChar(500), input.amendmentReason.trim())
          .query(`
            INSERT INTO dbo.ConsultationRevisions (ConsultationId, ClinicId, EditedBy, PreviousSnapshot, Reason)
            VALUES (@ConsultationId, @ClinicId, @EditedBy, @PreviousSnapshot, @Reason)
          `);
      }

      let consultationRow: Record<string, unknown>;
      if (!existing) {
        const ins = await new sql.Request(tx)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .input("VisitId", sql.UniqueIdentifier, input.visitId)
          .input("PatientId", sql.UniqueIdentifier, input.patientId)
          .input("DoctorId", sql.UniqueIdentifier, input.doctorId)
          .input("ChiefComplaints", sql.NVarChar(sql.MAX), input.chiefComplaints ?? null)
          .input("HistoryOfPresentIllness", sql.NVarChar(sql.MAX), input.historyOfPresentIllness ?? null)
          .input("MedicalHistoryNotes", sql.NVarChar(sql.MAX), input.medicalHistoryNotes ?? null)
          .input("ExaminationFindings", sql.NVarChar(sql.MAX), input.examinationFindings ?? null)
          .input("ClinicalAssessment", sql.NVarChar(sql.MAX), input.clinicalAssessment ?? null)
          .input("Diagnosis", sql.NVarChar(1000), input.diagnosis ?? null)
          .input("TreatmentPlan", sql.NVarChar(sql.MAX), input.treatmentPlan ?? null)
          .input("FollowUpDate", sql.Date, input.followUpDate ? new Date(input.followUpDate) : null)
          .input("Status", sql.NVarChar(24), input.complete ? "COMPLETED" : "DRAFT")
          .input("CompletedAt", sql.DateTime2(3), input.complete ? new Date() : null)
          .query(`
            INSERT INTO dbo.Consultations (
              ClinicId, VisitId, PatientId, DoctorId, ChiefComplaints, HistoryOfPresentIllness,
              MedicalHistoryNotes, ExaminationFindings, ClinicalAssessment, Diagnosis,
              TreatmentPlan, FollowUpDate, Status, CompletedAt
            ) OUTPUT INSERTED.*
            VALUES (
              @ClinicId, @VisitId, @PatientId, @DoctorId, @ChiefComplaints, @HistoryOfPresentIllness,
              @MedicalHistoryNotes, @ExaminationFindings, @ClinicalAssessment, @Diagnosis,
              @TreatmentPlan, @FollowUpDate, @Status, @CompletedAt
            )
          `);
        consultationRow = ins.recordset[0];
      } else {
        const upd = await new sql.Request(tx)
          .input("Id", sql.UniqueIdentifier, existing.Id)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .input("ChiefComplaints", sql.NVarChar(sql.MAX), input.chiefComplaints ?? null)
          .input("HistoryOfPresentIllness", sql.NVarChar(sql.MAX), input.historyOfPresentIllness ?? null)
          .input("MedicalHistoryNotes", sql.NVarChar(sql.MAX), input.medicalHistoryNotes ?? null)
          .input("ExaminationFindings", sql.NVarChar(sql.MAX), input.examinationFindings ?? null)
          .input("ClinicalAssessment", sql.NVarChar(sql.MAX), input.clinicalAssessment ?? null)
          .input("Diagnosis", sql.NVarChar(1000), input.diagnosis ?? null)
          .input("TreatmentPlan", sql.NVarChar(sql.MAX), input.treatmentPlan ?? null)
          .input("FollowUpDate", sql.Date, input.followUpDate ? new Date(input.followUpDate) : null)
          .input("Status", sql.NVarChar(24), input.complete || existing.Status === "COMPLETED" ? "COMPLETED" : "DRAFT")
          .query(`
            UPDATE dbo.Consultations
            SET ChiefComplaints = @ChiefComplaints, HistoryOfPresentIllness = @HistoryOfPresentIllness,
                MedicalHistoryNotes = @MedicalHistoryNotes, ExaminationFindings = @ExaminationFindings,
                ClinicalAssessment = @ClinicalAssessment, Diagnosis = @Diagnosis,
                TreatmentPlan = @TreatmentPlan, FollowUpDate = @FollowUpDate,
                Status = @Status, CompletedAt = CASE WHEN @Status = N'COMPLETED' AND CompletedAt IS NULL THEN SYSUTCDATETIME() ELSE CompletedAt END,
                UpdatedAt = SYSUTCDATETIME()
            OUTPUT INSERTED.*
            WHERE ClinicId = @ClinicId AND Id = @Id
          `);
        consultationRow = upd.recordset[0];
      }

      const consultationId = String(consultationRow.Id);
      await new sql.Request(tx)
        .input("ConsultationId", sql.UniqueIdentifier, consultationId)
        .query("DELETE FROM dbo.ConsultationSymptoms WHERE ConsultationId = @ConsultationId; DELETE FROM dbo.ConsultationDiagnoses WHERE ConsultationId = @ConsultationId;");

      for (const symptomId of input.symptomIds) {
        await new sql.Request(tx)
          .input("ConsultationId", sql.UniqueIdentifier, consultationId)
          .input("SymptomId", sql.UniqueIdentifier, symptomId)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .query("INSERT INTO dbo.ConsultationSymptoms (ConsultationId, SymptomId, ClinicId) VALUES (@ConsultationId, @SymptomId, @ClinicId)");
      }
      for (const diseaseId of input.diseaseIds) {
        await new sql.Request(tx)
          .input("ConsultationId", sql.UniqueIdentifier, consultationId)
          .input("DiseaseId", sql.UniqueIdentifier, diseaseId)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .query("INSERT INTO dbo.ConsultationDiagnoses (ConsultationId, DiseaseId, ClinicId) VALUES (@ConsultationId, @DiseaseId, @ClinicId)");
      }

      if (input.complete) {
        await new sql.Request(tx)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .input("VisitId", sql.UniqueIdentifier, input.visitId)
          .query("UPDATE dbo.Visits SET VisitStatus = N'COMPLETED', UpdatedAt = SYSUTCDATETIME() WHERE ClinicId = @ClinicId AND Id = @VisitId");
      }

      return { ...mapConsultation(consultationRow), symptomIds: input.symptomIds, diseaseIds: input.diseaseIds };
    });
  }

  async addVitals(input: Parameters<ConsultationRepository["addVitals"]>[0]): Promise<VitalsRecord> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("VisitId", sql.UniqueIdentifier, input.visitId)
      .input("ConsultationId", sql.UniqueIdentifier, input.consultationId)
      .input("BpSystolic", sql.SmallInt, input.bpSystolic ?? null)
      .input("BpDiastolic", sql.SmallInt, input.bpDiastolic ?? null)
      .input("PulseRate", sql.SmallInt, input.pulseRate ?? null)
      .input("TemperatureC", sql.Decimal(5, 2), input.temperatureC ?? null)
      .input("WeightKg", sql.Decimal(6, 2), input.weightKg ?? null)
      .input("HeightCm", sql.Decimal(6, 2), input.heightCm ?? null)
      .input("SpO2", sql.TinyInt, input.spo2 ?? null)
      .input("RespiratoryRate", sql.SmallInt, input.respiratoryRate ?? null)
      .input("Notes", sql.NVarChar(500), input.notes ?? null)
      .input("RecordedBy", sql.UniqueIdentifier, input.recordedBy)
      .query(`
        INSERT INTO dbo.ConsultationVitals (
          ClinicId, PatientId, VisitId, ConsultationId, BpSystolic, BpDiastolic, PulseRate,
          TemperatureC, WeightKg, HeightCm, SpO2, RespiratoryRate, Notes, RecordedBy
        ) OUTPUT INSERTED.*
        VALUES (
          @ClinicId, @PatientId, @VisitId, @ConsultationId, @BpSystolic, @BpDiastolic, @PulseRate,
          @TemperatureC, @WeightKg, @HeightCm, @SpO2, @RespiratoryRate, @Notes, @RecordedBy
        )
      `);
    return mapVitals(res.recordset[0]);
  }

  async listVitalsByPatient(clinicId: string, patientId: string): Promise<VitalsRecord[]> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .query("SELECT * FROM dbo.ConsultationVitals WHERE ClinicId = @ClinicId AND PatientId = @PatientId ORDER BY MeasuredAt DESC");
    return res.recordset.map(mapVitals);
  }
}

export class SqlServerPrescriptionRepository implements PrescriptionRepository {
  async create(input: Parameters<PrescriptionRepository["create"]>[0]): Promise<PrescriptionRecord> {
    return withSqlTransaction(async (tx) => {
      const rxRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("PatientId", sql.UniqueIdentifier, input.patientId)
        .input("VisitId", sql.UniqueIdentifier, input.visitId)
        .input("ConsultationId", sql.UniqueIdentifier, input.consultationId)
        .input("DoctorId", sql.UniqueIdentifier, input.doctorId)
        .input("DiagnosisReference", sql.NVarChar(1000), input.diagnosisReference ?? null)
        .input("GeneralInstructions", sql.NVarChar(2000), input.generalInstructions ?? null)
        .input("FollowUpDate", sql.Date, input.followUpDate ? new Date(input.followUpDate) : null)
        .input("FulfillmentType", sql.NVarChar(24), input.fulfillmentType)
        .input("Status", sql.NVarChar(24), input.finalize ? "FINALIZED" : "DRAFT")
        .input("FinalizedAt", sql.DateTime2(3), input.finalize ? new Date() : null)
        .query(`
          INSERT INTO dbo.Prescriptions (
            ClinicId, PatientId, VisitId, ConsultationId, DoctorId, DiagnosisReference,
            GeneralInstructions, FollowUpDate, FulfillmentType, Status, FinalizedAt
          ) OUTPUT INSERTED.*
          VALUES (
            @ClinicId, @PatientId, @VisitId, @ConsultationId, @DoctorId, @DiagnosisReference,
            @GeneralInstructions, @FollowUpDate, @FulfillmentType, @Status, @FinalizedAt
          )
        `);
      const rx = rxRes.recordset[0];
      const items: PrescriptionItemRecord[] = [];
      for (let idx = 0; idx < input.items.length; idx += 1) {
        const it = input.items[idx];
        const itemRes = await new sql.Request(tx)
          .input("PrescriptionId", sql.UniqueIdentifier, rx.Id)
          .input("MedicineId", sql.UniqueIdentifier, it.medicineId ?? null)
          .input("MedicineNameSnapshot", sql.NVarChar(160), it.medicineNameSnapshot)
          .input("StrengthSnapshot", sql.NVarChar(80), it.strengthSnapshot ?? null)
          .input("DosageFormSnapshot", sql.NVarChar(40), it.dosageFormSnapshot)
          .input("Dose", sql.NVarChar(80), it.dose)
          .input("Route", sql.NVarChar(60), it.route ?? null)
          .input("Frequency", sql.NVarChar(80), it.frequency)
          .input("Duration", sql.NVarChar(80), it.duration)
          .input("Quantity", sql.Decimal(10, 2), it.quantity)
          .input("MealTiming", sql.NVarChar(32), it.mealTiming)
          .input("TimeOfDay", sql.NVarChar(120), it.timeOfDay ?? null)
          .input("SpecialInstructions", sql.NVarChar(500), it.specialInstructions ?? null)
          .input("SortOrder", sql.Int, idx)
          .query(`
            INSERT INTO dbo.PrescriptionItems (
              PrescriptionId, MedicineId, MedicineNameSnapshot, StrengthSnapshot, DosageFormSnapshot,
              Dose, Route, Frequency, Duration, Quantity, MealTiming, TimeOfDay, SpecialInstructions, SortOrder
            ) OUTPUT INSERTED.*
            VALUES (
              @PrescriptionId, @MedicineId, @MedicineNameSnapshot, @StrengthSnapshot, @DosageFormSnapshot,
              @Dose, @Route, @Frequency, @Duration, @Quantity, @MealTiming, @TimeOfDay, @SpecialInstructions, @SortOrder
            )
          `);
        const row = itemRes.recordset[0];
        items.push({
          id: String(row.Id),
          prescriptionId: String(row.PrescriptionId),
          medicineId: row.MedicineId ? String(row.MedicineId) : null,
          medicineNameSnapshot: String(row.MedicineNameSnapshot),
          strengthSnapshot: row.StrengthSnapshot ? String(row.StrengthSnapshot) : null,
          dosageFormSnapshot: row.DosageFormSnapshot as DosageForm,
          dose: String(row.Dose),
          route: row.Route ? String(row.Route) : null,
          frequency: String(row.Frequency),
          duration: String(row.Duration),
          quantity: Number(row.Quantity),
          mealTiming: row.MealTiming as PrescriptionItemRecord["mealTiming"],
          timeOfDay: row.TimeOfDay ? String(row.TimeOfDay) : null,
          specialInstructions: row.SpecialInstructions ? String(row.SpecialInstructions) : null,
          sortOrder: Number(row.SortOrder),
        });
      }
      return {
        id: String(rx.Id),
        clinicId: String(rx.ClinicId),
        patientId: String(rx.PatientId),
        visitId: String(rx.VisitId),
        consultationId: String(rx.ConsultationId),
        doctorId: String(rx.DoctorId),
        prescriptionDate: new Date(rx.PrescriptionDate as string | Date),
        diagnosisReference: rx.DiagnosisReference ? String(rx.DiagnosisReference) : null,
        generalInstructions: rx.GeneralInstructions ? String(rx.GeneralInstructions) : null,
        followUpDate: dStr(rx.FollowUpDate),
        fulfillmentType: rx.FulfillmentType as FulfillmentType,
        languageCode: rx.LanguageCode as "en" | "hi" | "mr" | "kn",
        status: rx.Status as PrescriptionRecord["status"],
        finalizedAt: rx.FinalizedAt ? new Date(rx.FinalizedAt as string | Date) : null,
        createdAt: new Date(rx.CreatedAt as string | Date),
        updatedAt: new Date(rx.UpdatedAt as string | Date),
        items,
      };
    });
  }

  async findById(clinicId: string, id: string): Promise<PrescriptionRecord | null> {
    const pool = await getSqlPool();
    const rxRes = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .query(`
        SELECT p.*, pt.FullName AS PatientName, u.FullName AS DoctorName
        FROM dbo.Prescriptions p
        INNER JOIN dbo.Patients pt ON pt.Id = p.PatientId
        LEFT JOIN dbo.Users u ON u.Id = p.DoctorId
        WHERE p.ClinicId = @ClinicId AND p.Id = @Id
      `);
    const rx = rxRes.recordset[0];
    if (!rx) return null;
    const itemsRes = await pool.request()
      .input("PrescriptionId", sql.UniqueIdentifier, id)
      .query("SELECT * FROM dbo.PrescriptionItems WHERE PrescriptionId = @PrescriptionId ORDER BY SortOrder ASC");
    return {
      id: String(rx.Id),
      clinicId: String(rx.ClinicId),
      patientId: String(rx.PatientId),
      patientName: rx.PatientName ? String(rx.PatientName) : undefined,
      visitId: String(rx.VisitId),
      consultationId: String(rx.ConsultationId),
      doctorId: String(rx.DoctorId),
      doctorName: rx.DoctorName ? String(rx.DoctorName) : undefined,
      prescriptionDate: new Date(rx.PrescriptionDate as string | Date),
      diagnosisReference: rx.DiagnosisReference ? String(rx.DiagnosisReference) : null,
      generalInstructions: rx.GeneralInstructions ? String(rx.GeneralInstructions) : null,
      followUpDate: dStr(rx.FollowUpDate),
      fulfillmentType: rx.FulfillmentType as FulfillmentType,
      languageCode: rx.LanguageCode as "en" | "hi" | "mr" | "kn",
      status: rx.Status as PrescriptionRecord["status"],
      finalizedAt: rx.FinalizedAt ? new Date(rx.FinalizedAt as string | Date) : null,
      createdAt: new Date(rx.CreatedAt as string | Date),
      updatedAt: new Date(rx.UpdatedAt as string | Date),
      items: itemsRes.recordset.map((row) => ({
        id: String(row.Id),
        prescriptionId: String(row.PrescriptionId),
        medicineId: row.MedicineId ? String(row.MedicineId) : null,
        medicineNameSnapshot: String(row.MedicineNameSnapshot),
        strengthSnapshot: row.StrengthSnapshot ? String(row.StrengthSnapshot) : null,
        dosageFormSnapshot: row.DosageFormSnapshot as DosageForm,
        dose: String(row.Dose),
        route: row.Route ? String(row.Route) : null,
        frequency: String(row.Frequency),
        duration: String(row.Duration),
        quantity: Number(row.Quantity),
        mealTiming: row.MealTiming as PrescriptionItemRecord["mealTiming"],
        timeOfDay: row.TimeOfDay ? String(row.TimeOfDay) : null,
        specialInstructions: row.SpecialInstructions ? String(row.SpecialInstructions) : null,
        sortOrder: Number(row.SortOrder),
      })),
    };
  }

  async listByPatient(clinicId: string, patientId: string): Promise<PrescriptionRecord[]> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .query("SELECT Id FROM dbo.Prescriptions WHERE ClinicId = @ClinicId AND PatientId = @PatientId ORDER BY PrescriptionDate DESC");
    const out: PrescriptionRecord[] = [];
    for (const row of res.recordset) {
      const full = await this.findById(clinicId, String(row.Id));
      if (full) out.push(full);
    }
    return out;
  }

  async finalize(clinicId: string, id: string): Promise<PrescriptionRecord | null> {
    const pool = await getSqlPool();
    await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, id)
      .query(`
        UPDATE dbo.Prescriptions
        SET Status = N'FINALIZED', FinalizedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
        WHERE ClinicId = @ClinicId AND Id = @Id AND Status = N'DRAFT'
      `);
    return this.findById(clinicId, id);
  }
}

export class SqlServerInventoryRepository implements InventoryRepository {
  async listBatches(clinicId: string, filter: { medicineId?: string; q?: string; expiryFilter?: "all" | "expired" | "near_expiry" | "low_stock" }): Promise<StockBatchRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const where = ["b.ClinicId = @ClinicId"];
    if (filter.medicineId) {
      where.push("b.MedicineId = @MedicineId");
      req.input("MedicineId", sql.UniqueIdentifier, filter.medicineId);
    }
    if (filter.q?.trim()) {
      where.push("(m.MedicineName LIKE @Q OR b.BatchNumber LIKE @Q)");
      req.input("Q", sql.NVarChar(160), `%${filter.q.trim()}%`);
    }
    if (filter.expiryFilter === "expired") where.push("b.ExpiryDate < CAST(SYSUTCDATETIME() AS DATE)");
    else if (filter.expiryFilter === "near_expiry") where.push("b.ExpiryDate >= CAST(SYSUTCDATETIME() AS DATE) AND b.ExpiryDate <= DATEADD(DAY, 30, CAST(SYSUTCDATETIME() AS DATE))");
    else if (filter.expiryFilter === "low_stock") where.push("b.AvailableQuantity <= m.LowStockThreshold");
    const res = await req.query(`
      SELECT b.*, m.MedicineName FROM dbo.StockBatches b
      INNER JOIN dbo.Medicines m ON m.Id = b.MedicineId
      WHERE ${where.join(" AND ")}
      ORDER BY b.ExpiryDate ASC
    `);
    return res.recordset.map(mapBatch);
  }

  async findBatchById(clinicId: string, batchId: string): Promise<StockBatchRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, batchId)
      .query("SELECT b.*, m.MedicineName FROM dbo.StockBatches b INNER JOIN dbo.Medicines m ON m.Id = b.MedicineId WHERE b.ClinicId = @ClinicId AND b.Id = @Id");
    return res.recordset[0] ? mapBatch(res.recordset[0]) : null;
  }

  async addBatch(input: Parameters<InventoryRepository["addBatch"]>[0]): Promise<StockBatchRecord> {
    return withSqlTransaction(async (tx) => {
      const ins = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("MedicineId", sql.UniqueIdentifier, input.medicineId)
        .input("BatchNumber", sql.NVarChar(80), input.batchNumber)
        .input("ManufacturingDate", sql.Date, input.manufacturingDate ? new Date(input.manufacturingDate) : null)
        .input("ExpiryDate", sql.Date, new Date(input.expiryDate))
        .input("PurchasePrice", sql.Decimal(18, 2), input.purchasePrice)
        .input("SellingPrice", sql.Decimal(18, 2), input.sellingPrice)
        .input("InitialQuantity", sql.Decimal(12, 2), input.initialQuantity)
        .input("AvailableQuantity", sql.Decimal(12, 2), input.initialQuantity)
        .input("Supplier", sql.NVarChar(160), input.supplier ?? null)
        .input("ReceivedDate", sql.Date, new Date(input.receivedDate))
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.StockBatches (
            ClinicId, MedicineId, BatchNumber, ManufacturingDate, ExpiryDate,
            PurchasePrice, SellingPrice, InitialQuantity, AvailableQuantity, Supplier, ReceivedDate, CreatedBy
          ) OUTPUT INSERTED.*
          VALUES (
            @ClinicId, @MedicineId, @BatchNumber, @ManufacturingDate, @ExpiryDate,
            @PurchasePrice, @SellingPrice, @InitialQuantity, @AvailableQuantity, @Supplier, @ReceivedDate, @CreatedBy
          )
        `);
      const batch = mapBatch(ins.recordset[0]);
      await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("MedicineId", sql.UniqueIdentifier, input.medicineId)
        .input("BatchId", sql.UniqueIdentifier, batch.id)
        .input("QuantityDelta", sql.Decimal(12, 2), input.initialQuantity)
        .input("Reason", sql.NVarChar(500), "Stock batch received.")
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.StockMovements (ClinicId, MedicineId, BatchId, MovementType, QuantityDelta, Reason, CreatedBy)
          VALUES (@ClinicId, @MedicineId, @BatchId, N'RECEIVED', @QuantityDelta, @Reason, @CreatedBy)
        `);
      return batch;
    });
  }

  async adjustStock(input: Parameters<InventoryRepository["adjustStock"]>[0]): Promise<StockBatchRecord> {
    return withSqlTransaction(async (tx) => {
      const delta = input.movementType === "ADJUSTMENT_IN" ? input.quantity : -input.quantity;
      const upd = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("BatchId", sql.UniqueIdentifier, input.batchId)
        .input("Delta", sql.Decimal(12, 2), delta)
        .query(`
          UPDATE dbo.StockBatches
          SET AvailableQuantity = AvailableQuantity + @Delta, UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.*
          WHERE ClinicId = @ClinicId AND Id = @BatchId AND (AvailableQuantity + @Delta) >= 0
        `);
      if (!upd.recordset[0]) {
        throw new AppError("Insufficient stock or batch not found. Negative stock is not permitted.", "INSUFFICIENT_STOCK", 409);
      }
      const batch = mapBatch(upd.recordset[0]);
      await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("MedicineId", sql.UniqueIdentifier, batch.medicineId)
        .input("BatchId", sql.UniqueIdentifier, batch.id)
        .input("MovementType", sql.NVarChar(32), input.movementType)
        .input("QuantityDelta", sql.Decimal(12, 2), delta)
        .input("Reason", sql.NVarChar(500), input.reason)
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.StockMovements (ClinicId, MedicineId, BatchId, MovementType, QuantityDelta, Reason, CreatedBy)
          VALUES (@ClinicId, @MedicineId, @BatchId, @MovementType, @QuantityDelta, @Reason, @CreatedBy)
        `);
      return batch;
    });
  }

  async listMovements(clinicId: string, limit = 100): Promise<StockMovementRecord[]> {
    const safeLimit = Math.max(1, Math.min(250, Math.floor(limit)));
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Limit", sql.Int, safeLimit)
      .query(`
        SELECT TOP (@Limit) sm.*, m.MedicineName, b.BatchNumber
        FROM dbo.StockMovements sm
        INNER JOIN dbo.Medicines m ON m.Id = sm.MedicineId
        INNER JOIN dbo.StockBatches b ON b.Id = sm.BatchId
        WHERE sm.ClinicId = @ClinicId
        ORDER BY sm.CreatedAt DESC
      `);
    return res.recordset.map((r) => ({
      id: String(r.Id),
      clinicId: String(r.ClinicId),
      medicineId: String(r.MedicineId),
      medicineName: r.MedicineName ? String(r.MedicineName) : undefined,
      batchId: String(r.BatchId),
      batchNumber: r.BatchNumber ? String(r.BatchNumber) : undefined,
      movementType: r.MovementType as StockMovementType,
      quantityDelta: Number(r.QuantityDelta),
      referenceType: r.ReferenceType ? String(r.ReferenceType) : null,
      referenceId: r.ReferenceId ? String(r.ReferenceId) : null,
      reason: String(r.Reason),
      createdBy: String(r.CreatedBy),
      createdAt: new Date(r.CreatedAt as string | Date),
    }));
  }

  async dispenseInTransaction(input: Parameters<InventoryRepository["dispenseInTransaction"]>[0]): Promise<DispensingRecord> {
    return withSqlTransaction(async (tx) => {
      const dispRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("PatientId", sql.UniqueIdentifier, input.patientId)
        .input("VisitId", sql.UniqueIdentifier, input.visitId)
        .input("PrescriptionId", sql.UniqueIdentifier, input.prescriptionId)
        .input("FulfillmentType", sql.NVarChar(24), input.fulfillmentType)
        .input("DispensedBy", sql.UniqueIdentifier, input.dispensedBy)
        .query(`
          INSERT INTO dbo.Dispensings (ClinicId, PatientId, VisitId, PrescriptionId, FulfillmentType, DispensedBy)
          OUTPUT INSERTED.*
          VALUES (@ClinicId, @PatientId, @VisitId, @PrescriptionId, @FulfillmentType, @DispensedBy)
        `);
      const dispensing = dispRes.recordset[0];
      const resultItems: DispensingRecord["items"] = [];

      if (input.fulfillmentType === "IN_CLINIC") {
        for (const item of input.items) {
          const batchRes = await new sql.Request(tx)
            .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
            .input("BatchId", sql.UniqueIdentifier, item.batchId)
            .input("MedicineId", sql.UniqueIdentifier, item.medicineId)
            .input("Qty", sql.Decimal(12, 2), item.quantityDispensed)
            .input("BusinessDate", sql.Date, new Date(input.businessDate))
            .query(`
              UPDATE dbo.StockBatches
              SET AvailableQuantity = AvailableQuantity - @Qty, UpdatedAt = SYSUTCDATETIME()
              OUTPUT INSERTED.SellingPrice
              WHERE ClinicId = @ClinicId AND Id = @BatchId AND MedicineId = @MedicineId
                AND ExpiryDate >= @BusinessDate AND AvailableQuantity >= @Qty
            `);
          if (!batchRes.recordset[0]) {
            throw new AppError("Batch is expired, mismatched, or has insufficient stock.", "DISPENSE_BLOCKED", 409);
          }
          const unitSellingPrice = Number(batchRes.recordset[0].SellingPrice);

          const diRes = await new sql.Request(tx)
            .input("DispensingId", sql.UniqueIdentifier, dispensing.Id)
            .input("PrescriptionItemId", sql.UniqueIdentifier, item.prescriptionItemId)
            .input("MedicineId", sql.UniqueIdentifier, item.medicineId)
            .input("BatchId", sql.UniqueIdentifier, item.batchId)
            .input("QuantityDispensed", sql.Decimal(12, 2), item.quantityDispensed)
            .input("UnitSellingPrice", sql.Decimal(18, 2), unitSellingPrice)
            .query(`
              INSERT INTO dbo.DispensingItems (DispensingId, PrescriptionItemId, MedicineId, BatchId, QuantityDispensed, UnitSellingPrice)
              OUTPUT INSERTED.*
              VALUES (@DispensingId, @PrescriptionItemId, @MedicineId, @BatchId, @QuantityDispensed, @UnitSellingPrice)
            `);
          resultItems.push({
            id: String(diRes.recordset[0].Id),
            prescriptionItemId: item.prescriptionItemId,
            medicineId: item.medicineId,
            batchId: item.batchId,
            quantityDispensed: item.quantityDispensed,
            unitSellingPrice,
          });

          await new sql.Request(tx)
            .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
            .input("MedicineId", sql.UniqueIdentifier, item.medicineId)
            .input("BatchId", sql.UniqueIdentifier, item.batchId)
            .input("QuantityDelta", sql.Decimal(12, 2), -item.quantityDispensed)
            .input("ReferenceId", sql.NVarChar(100), String(dispensing.Id))
            .input("Reason", sql.NVarChar(500), "In-clinic prescription dispensing.")
            .input("CreatedBy", sql.UniqueIdentifier, input.dispensedBy)
            .query(`
              INSERT INTO dbo.StockMovements (ClinicId, MedicineId, BatchId, MovementType, QuantityDelta, ReferenceType, ReferenceId, Reason, CreatedBy)
              VALUES (@ClinicId, @MedicineId, @BatchId, N'DISPENSE', @QuantityDelta, N'Dispensing', @ReferenceId, @Reason, @CreatedBy)
            `);
        }
      }

      return {
        id: String(dispensing.Id),
        clinicId: String(dispensing.ClinicId),
        patientId: String(dispensing.PatientId),
        visitId: String(dispensing.VisitId),
        prescriptionId: String(dispensing.PrescriptionId),
        fulfillmentType: dispensing.FulfillmentType as "IN_CLINIC" | "EXTERNAL",
        dispensedBy: String(dispensing.DispensedBy),
        dispensedAt: new Date(dispensing.DispensedAt as string | Date),
        items: resultItems,
      };
    });
  }
}

export class SqlServerBillingRepository implements BillingRepository {
  async createInvoice(input: Parameters<BillingRepository["createInvoice"]>[0]): Promise<InvoiceRecord> {
    return withSqlTransaction(async (tx) => {
      const counterRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`
          MERGE dbo.InvoiceNumberCounters WITH (HOLDLOCK) AS target
          USING (SELECT @ClinicId AS ClinicId) AS source ON target.ClinicId = source.ClinicId
          WHEN MATCHED THEN UPDATE SET LastNumber = target.LastNumber + 1, UpdatedAt = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN INSERT (ClinicId, LastNumber) VALUES (@ClinicId, 1)
          OUTPUT INSERTED.LastNumber;
        `);
      const seq = Number(counterRes.recordset[0].LastNumber);
      const invoiceNumber = `INV-${String(seq).padStart(6, "0")}`;
      const status = input.outstandingAmount === 0 ? "PAID" : "UNPAID";

      const invRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("PatientId", sql.UniqueIdentifier, input.patientId)
        .input("VisitId", sql.UniqueIdentifier, input.visitId)
        .input("InvoiceNumber", sql.NVarChar(40), invoiceNumber)
        .input("ConsultationFee", sql.Decimal(18, 2), input.consultationFee)
        .input("MedicineAmount", sql.Decimal(18, 2), input.medicineAmount)
        .input("DiscountAmount", sql.Decimal(18, 2), input.discountAmount)
        .input("TaxAmount", sql.Decimal(18, 2), input.taxAmount)
        .input("TotalAmount", sql.Decimal(18, 2), input.totalAmount)
        .input("OutstandingAmount", sql.Decimal(18, 2), input.outstandingAmount)
        .input("Status", sql.NVarChar(24), status)
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.Invoices (
            ClinicId, PatientId, VisitId, InvoiceNumber, ConsultationFee, MedicineAmount,
            DiscountAmount, TaxAmount, TotalAmount, PaidAmount, OutstandingAmount, Status, CreatedBy
          ) OUTPUT INSERTED.*
          VALUES (
            @ClinicId, @PatientId, @VisitId, @InvoiceNumber, @ConsultationFee, @MedicineAmount,
            @DiscountAmount, @TaxAmount, @TotalAmount, 0, @OutstandingAmount, @Status, @CreatedBy
          )
        `);
      const inv = invRes.recordset[0];
      const lines: InvoiceLineRecord[] = [];
      for (const l of input.lines) {
        const lr = await new sql.Request(tx)
          .input("InvoiceId", sql.UniqueIdentifier, inv.Id)
          .input("MedicineId", sql.UniqueIdentifier, l.medicineId ?? null)
          .input("Description", sql.NVarChar(255), l.description)
          .input("Quantity", sql.Decimal(12, 2), l.quantity)
          .input("UnitPrice", sql.Decimal(18, 2), l.unitPrice)
          .input("LineTotal", sql.Decimal(18, 2), l.lineTotal)
          .query(`
            INSERT INTO dbo.InvoiceLines (InvoiceId, MedicineId, Description, Quantity, UnitPrice, LineTotal)
            OUTPUT INSERTED.*
            VALUES (@InvoiceId, @MedicineId, @Description, @Quantity, @UnitPrice, @LineTotal)
          `);
        const row = lr.recordset[0];
        lines.push({
          id: String(row.Id),
          invoiceId: String(row.InvoiceId),
          medicineId: row.MedicineId ? String(row.MedicineId) : null,
          description: String(row.Description),
          quantity: Number(row.Quantity),
          unitPrice: Number(row.UnitPrice),
          lineTotal: Number(row.LineTotal),
        });
      }
      return mapInvoice(inv, lines, []);
    });
  }

  async listInvoices(clinicId: string, ownerDoctorId?: string): Promise<InvoiceRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const ownerClause = ownerDoctorId ? "AND p.OwnerDoctorId = @OwnerDoctorId" : "";
    if (ownerDoctorId) req.input("OwnerDoctorId", sql.UniqueIdentifier, ownerDoctorId);
    const res = await req.query(`
      SELECT i.*, p.FullName AS PatientName
      FROM dbo.Invoices i
      INNER JOIN dbo.Patients p ON p.Id = i.PatientId
      WHERE i.ClinicId = @ClinicId ${ownerClause}
      ORDER BY i.CreatedAt DESC
    `);
    return res.recordset.map((r) => mapInvoice(r));
  }

  async findInvoiceById(clinicId: string, invoiceId: string): Promise<InvoiceRecord | null> {
    const pool = await getSqlPool();
    const res = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, invoiceId)
      .query("SELECT i.*, p.FullName AS PatientName FROM dbo.Invoices i INNER JOIN dbo.Patients p ON p.Id = i.PatientId WHERE i.ClinicId = @ClinicId AND i.Id = @Id");
    if (!res.recordset[0]) return null;
    const linesRes = await pool.request()
      .input("InvoiceId", sql.UniqueIdentifier, invoiceId)
      .query("SELECT * FROM dbo.InvoiceLines WHERE InvoiceId = @InvoiceId");
    const payRes = await pool.request()
      .input("InvoiceId", sql.UniqueIdentifier, invoiceId)
      .query("SELECT * FROM dbo.Payments WHERE InvoiceId = @InvoiceId ORDER BY PaymentDate DESC");
    return mapInvoice(
      res.recordset[0],
      linesRes.recordset.map((r) => ({
        id: String(r.Id),
        invoiceId: String(r.InvoiceId),
        medicineId: r.MedicineId ? String(r.MedicineId) : null,
        description: String(r.Description),
        quantity: Number(r.Quantity),
        unitPrice: Number(r.UnitPrice),
        lineTotal: Number(r.LineTotal),
      })),
      payRes.recordset.map((r) => ({
        id: String(r.Id),
        clinicId: String(r.ClinicId),
        invoiceId: String(r.InvoiceId),
        patientId: String(r.PatientId),
        amount: Number(r.Amount),
        paymentMethod: r.PaymentMethod as PaymentMethod,
        transactionReference: r.TransactionReference ? String(r.TransactionReference) : null,
        paymentDate: new Date(r.PaymentDate as string | Date),
        recordedBy: String(r.RecordedBy),
      })),
    );
  }

  async recordPayment(input: Parameters<BillingRepository["recordPayment"]>[0]): Promise<PaymentRecord> {
    return withSqlTransaction(async (tx) => {
      const invRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("InvoiceId", sql.UniqueIdentifier, input.invoiceId)
        .query("SELECT TotalAmount, PaidAmount, OutstandingAmount, Status FROM dbo.Invoices WITH (UPDLOCK) WHERE ClinicId = @ClinicId AND Id = @InvoiceId");
      const inv = invRes.recordset[0];
      if (!inv || inv.Status === "VOID") {
        throw new AppError("Invoice not found or voided.", "INVOICE_NOT_FOUND", 404);
      }
      const outstandingPaise = rupeesToPaise(Number(inv.OutstandingAmount));
      const paymentPaise = rupeesToPaise(input.amount);
      if (paymentPaise > outstandingPaise) {
        throw new AppError("Payment amount exceeds the outstanding balance.", "PAYMENT_EXCEEDS_BALANCE", 409);
      }
      const newPaid = paiseToRupees(rupeesToPaise(Number(inv.PaidAmount)) + paymentPaise);
      const newOutstanding = paiseToRupees(outstandingPaise - paymentPaise);
      const newStatus = newOutstanding === 0 ? "PAID" : "PARTIALLY_PAID";

      await new sql.Request(tx)
        .input("InvoiceId", sql.UniqueIdentifier, input.invoiceId)
        .input("PaidAmount", sql.Decimal(18, 2), newPaid)
        .input("OutstandingAmount", sql.Decimal(18, 2), newOutstanding)
        .input("Status", sql.NVarChar(24), newStatus)
        .query("UPDATE dbo.Invoices SET PaidAmount = @PaidAmount, OutstandingAmount = @OutstandingAmount, Status = @Status, UpdatedAt = SYSUTCDATETIME() WHERE Id = @InvoiceId");

      const payRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("InvoiceId", sql.UniqueIdentifier, input.invoiceId)
        .input("PatientId", sql.UniqueIdentifier, input.patientId)
        .input("Amount", sql.Decimal(18, 2), paiseToRupees(paymentPaise))
        .input("PaymentMethod", sql.NVarChar(24), input.paymentMethod)
        .input("TransactionReference", sql.NVarChar(120), input.transactionReference ?? null)
        .input("RecordedBy", sql.UniqueIdentifier, input.recordedBy)
        .query(`
          INSERT INTO dbo.Payments (ClinicId, InvoiceId, PatientId, Amount, PaymentMethod, TransactionReference, RecordedBy)
          OUTPUT INSERTED.*
          VALUES (@ClinicId, @InvoiceId, @PatientId, @Amount, @PaymentMethod, @TransactionReference, @RecordedBy)
        `);
      const r = payRes.recordset[0];
      return {
        id: String(r.Id),
        clinicId: String(r.ClinicId),
        invoiceId: String(r.InvoiceId),
        patientId: String(r.PatientId),
        amount: Number(r.Amount),
        paymentMethod: r.PaymentMethod as PaymentMethod,
        transactionReference: r.TransactionReference ? String(r.TransactionReference) : null,
        paymentDate: new Date(r.PaymentDate as string | Date),
        recordedBy: String(r.RecordedBy),
      };
    });
  }

  async getDashboardSummary(clinicId: string, businessDate: string, ownerDoctorId?: string): Promise<DashboardSummary> {
    const pool = await getSqlPool();
    const visitReq = pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("BusinessDate", sql.Date, new Date(businessDate));
    const docFilter = ownerDoctorId ? "AND DoctorId = @DoctorId" : "";
    if (ownerDoctorId) visitReq.input("DoctorId", sql.UniqueIdentifier, ownerDoctorId);

    const vRes = await visitReq.query(`
      SELECT
        COUNT(*) AS TotalVisits,
        SUM(CASE WHEN VisitStatus = N'WAITING' THEN 1 ELSE 0 END) AS Waiting,
        SUM(CASE WHEN VisitStatus = N'IN_CONSULTATION' THEN 1 ELSE 0 END) AS InConsultation,
        SUM(CASE WHEN VisitStatus = N'COMPLETED' THEN 1 ELSE 0 END) AS Completed
      FROM dbo.Visits
      WHERE ClinicId = @ClinicId AND BusinessDate = @BusinessDate ${docFilter}
    `);

    const recentReq = pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("BusinessDate", sql.Date, new Date(businessDate));
    const vDocFilter = ownerDoctorId ? "AND v.DoctorId = @DoctorId" : "";
    if (ownerDoctorId) recentReq.input("DoctorId", sql.UniqueIdentifier, ownerDoctorId);
    const recentRes = await recentReq.query(`
      SELECT TOP 10 v.*, p.FullName AS PatientName, p.PatientNumber, u.FullName AS DoctorName
      FROM dbo.Visits v
      INNER JOIN dbo.Patients p ON p.Id = v.PatientId
      LEFT JOIN dbo.Users u ON u.Id = v.DoctorId
      WHERE v.ClinicId = @ClinicId AND v.BusinessDate = @BusinessDate ${vDocFilter}
      ORDER BY v.TokenNumber ASC
    `);

    const stockRes = await pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("BusinessDate", sql.Date, new Date(businessDate))
      .query(`
        SELECT
          SUM(CASE WHEN b.AvailableQuantity <= m.LowStockThreshold THEN 1 ELSE 0 END) AS LowStockCount,
          SUM(CASE WHEN b.ExpiryDate >= @BusinessDate AND b.ExpiryDate <= DATEADD(DAY, 30, @BusinessDate) THEN 1 ELSE 0 END) AS NearExpiryCount
        FROM dbo.StockBatches b
        INNER JOIN dbo.Medicines m ON m.Id = b.MedicineId
        WHERE b.ClinicId = @ClinicId AND b.AvailableQuantity > 0
      `);

    const pReq = pool.request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("BusinessDate", sql.Date, new Date(businessDate));
    const pDocFilter = ownerDoctorId ? "AND pt.OwnerDoctorId = @DoctorId" : "";
    if (ownerDoctorId) pReq.input("DoctorId", sql.UniqueIdentifier, ownerDoctorId);
    const paySumRes = await pReq.query(`
      SELECT COALESCE(SUM(pay.Amount), 0) AS TodayCollection
      FROM dbo.Payments pay
      INNER JOIN dbo.Patients pt ON pt.Id = pay.PatientId
      WHERE pay.ClinicId = @ClinicId AND CAST(pay.PaymentDate AS DATE) = @BusinessDate ${pDocFilter}
    `);

    const iReq = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    if (ownerDoctorId) iReq.input("DoctorId", sql.UniqueIdentifier, ownerDoctorId);
    const invSumRes = await iReq.query(`
      SELECT COUNT(*) AS PendingCount, COALESCE(SUM(i.OutstandingAmount), 0) AS PendingAmount
      FROM dbo.Invoices i
      INNER JOIN dbo.Patients pt ON pt.Id = i.PatientId
      WHERE i.ClinicId = @ClinicId AND i.Status IN (N'UNPAID', N'PARTIALLY_PAID') ${pDocFilter}
    `);

    return {
      businessDate,
      todayVisits: Number(vRes.recordset[0]?.TotalVisits ?? 0),
      waiting: Number(vRes.recordset[0]?.Waiting ?? 0),
      inConsultation: Number(vRes.recordset[0]?.InConsultation ?? 0),
      completed: Number(vRes.recordset[0]?.Completed ?? 0),
      todayCollection: Number(paySumRes.recordset[0]?.TodayCollection ?? 0),
      pendingInvoicesCount: Number(invSumRes.recordset[0]?.PendingCount ?? 0),
      pendingAmount: Number(invSumRes.recordset[0]?.PendingAmount ?? 0),
      lowStockCount: Number(stockRes.recordset[0]?.LowStockCount ?? 0),
      nearExpiryCount: Number(stockRes.recordset[0]?.NearExpiryCount ?? 0),
      recentVisits: recentRes.recordset.map(mapVisit),
    };
  }
}
