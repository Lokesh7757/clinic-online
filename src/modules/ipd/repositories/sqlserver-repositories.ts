import sql from "mssql";
import { getSqlPool, withSqlTransaction } from "@/lib/db/sqlserver";
import { AppError } from "@/lib/errors";
import { generateAdmissionNumber } from "@/modules/ipd/services/ipd-rules";
import type { IpdRepository } from "@/modules/ipd/repositories/interfaces";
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
  MedicineOrderStatus,
  OrderFrequencyType,
  WardType,
} from "@/modules/ipd/types";

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export class SqlServerIpdRepository implements IpdRepository {
  async listWards(clinicId: string): Promise<IpdWardRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .query(`SELECT * FROM dbo.IpdWards WHERE ClinicId = @ClinicId ORDER BY WardName ASC`);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      wardName: r.WardName,
      wardType: r.WardType as WardType,
      description: r.Description ?? null,
      defaultBedRate: Number(r.DefaultBedRate),
      isActive: Boolean(r.IsActive),
      createdBy: r.CreatedBy,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    }));
  }

  async createWard(input: {
    clinicId: string;
    wardName: string;
    wardType: WardType;
    description: string | null;
    defaultBedRate: number;
    createdBy: string;
  }): Promise<IpdWardRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("WardName", sql.NVarChar(120), input.wardName)
      .input("WardType", sql.NVarChar(40), input.wardType)
      .input("Description", sql.NVarChar(500), input.description)
      .input("DefaultBedRate", sql.Decimal(18, 2), input.defaultBedRate)
      .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
      .query(`
        INSERT INTO dbo.IpdWards (ClinicId, WardName, WardType, Description, DefaultBedRate, CreatedBy)
        OUTPUT INSERTED.*
        VALUES (@ClinicId, @WardName, @WardType, @Description, @DefaultBedRate, @CreatedBy);
      `);
    const r = res.recordset[0];
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      wardName: r.WardName,
      wardType: r.WardType as WardType,
      description: r.Description ?? null,
      defaultBedRate: Number(r.DefaultBedRate),
      isActive: Boolean(r.IsActive),
      createdBy: r.CreatedBy,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    };
  }

  async listBeds(clinicId: string, wardId?: string): Promise<IpdBedRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    let where = "WHERE b.ClinicId = @ClinicId";
    if (wardId) {
      req.input("WardId", sql.UniqueIdentifier, wardId);
      where += " AND b.WardId = @WardId";
    }
    const res = await req.query(`
      SELECT b.*, w.WardName
      FROM dbo.IpdBeds b
      INNER JOIN dbo.IpdWards w ON w.Id = b.WardId
      ${where}
      ORDER BY w.WardName ASC, b.BedNumber ASC
    `);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      wardId: r.WardId,
      wardName: r.WardName,
      bedNumber: r.BedNumber,
      dailyRate: r.DailyRate !== null && r.DailyRate !== undefined ? Number(r.DailyRate) : null,
      status: r.Status as BedStatus,
      isActive: Boolean(r.IsActive),
      notes: r.Notes ?? null,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    }));
  }

  async createBed(input: {
    clinicId: string;
    wardId: string;
    bedNumber: string;
    dailyRate: number | null;
    status: BedStatus;
    notes: string | null;
  }): Promise<IpdBedRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("WardId", sql.UniqueIdentifier, input.wardId)
      .input("BedNumber", sql.NVarChar(40), input.bedNumber)
      .input("DailyRate", sql.Decimal(18, 2), input.dailyRate)
      .input("Status", sql.NVarChar(24), input.status)
      .input("Notes", sql.NVarChar(300), input.notes)
      .query(`
        INSERT INTO dbo.IpdBeds (ClinicId, WardId, BedNumber, DailyRate, Status, Notes)
        OUTPUT INSERTED.*
        VALUES (@ClinicId, @WardId, @BedNumber, @DailyRate, @Status, @Notes);
      `);
    const r = res.recordset[0];
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      wardId: r.WardId,
      bedNumber: r.BedNumber,
      dailyRate: r.DailyRate !== null && r.DailyRate !== undefined ? Number(r.DailyRate) : null,
      status: r.Status as BedStatus,
      isActive: Boolean(r.IsActive),
      notes: r.Notes ?? null,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    };
  }

  private mapAdmission(r: Record<string, unknown>): IpdAdmissionRecord {
    return {
      id: String(r.Id),
      clinicId: String(r.ClinicId),
      admissionNumber: String(r.AdmissionNumber),
      patientId: String(r.PatientId),
      patientName: r.PatientName ? String(r.PatientName) : undefined,
      admittingDoctorId: String(r.AdmittingDoctorId),
      admittingDoctorName: r.DoctorName ? String(r.DoctorName) : undefined,
      currentWardId: String(r.CurrentWardId),
      wardName: r.WardName ? String(r.WardName) : undefined,
      currentBedId: String(r.CurrentBedId),
      bedNumber: r.BedNumber ? String(r.BedNumber) : undefined,
      admissionType: r.AdmissionType as AdmissionType,
      status: r.Status as AdmissionStatus,
      admittedAt: new Date(r.AdmittedAt as string),
      dischargedAt: r.DischargedAt ? new Date(r.DischargedAt as string) : null,
      admissionReason: String(r.AdmissionReason),
      provisionalDiagnosis: r.ProvisionalDiagnosis ? String(r.ProvisionalDiagnosis) : null,
      initialObservations: r.InitialObservations ? String(r.InitialObservations) : null,
      cancellationReason: r.CancellationReason ? String(r.CancellationReason) : null,
      createdBy: String(r.CreatedBy),
      createdAt: new Date(r.CreatedAt as string),
      updatedAt: new Date(r.UpdatedAt as string),
    };
  }

  async listAdmissions(
    clinicId: string,
    filter?: { status?: AdmissionStatus; doctorId?: string },
  ): Promise<IpdAdmissionRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const clauses = ["a.ClinicId = @ClinicId"];
    if (filter?.status) {
      req.input("Status", sql.NVarChar(24), filter.status);
      clauses.push("a.Status = @Status");
    }
    if (filter?.doctorId) {
      req.input("DoctorId", sql.UniqueIdentifier, filter.doctorId);
      clauses.push("a.AdmittingDoctorId = @DoctorId");
    }
    const res = await req.query(`
      SELECT a.*, p.FullName AS PatientName, u.FullName AS DoctorName,
             w.WardName, b.BedNumber
      FROM dbo.IpdAdmissions a
      INNER JOIN dbo.Patients p ON p.Id = a.PatientId
      INNER JOIN dbo.Users u ON u.Id = a.AdmittingDoctorId
      INNER JOIN dbo.IpdWards w ON w.Id = a.CurrentWardId
      INNER JOIN dbo.IpdBeds b ON b.Id = a.CurrentBedId
      WHERE ${clauses.join(" AND ")}
      ORDER BY a.AdmittedAt DESC
    `);
    return res.recordset.map((r) => this.mapAdmission(r));
  }

  async findAdmissionById(
    clinicId: string,
    admissionId: string,
  ): Promise<IpdAdmissionRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, admissionId)
      .query(`
        SELECT a.*, p.FullName AS PatientName, u.FullName AS DoctorName,
               w.WardName, b.BedNumber
        FROM dbo.IpdAdmissions a
        INNER JOIN dbo.Patients p ON p.Id = a.PatientId
        INNER JOIN dbo.Users u ON u.Id = a.AdmittingDoctorId
        INNER JOIN dbo.IpdWards w ON w.Id = a.CurrentWardId
        INNER JOIN dbo.IpdBeds b ON b.Id = a.CurrentBedId
        WHERE a.ClinicId = @ClinicId AND a.Id = @Id
      `);
    return res.recordset[0] ? this.mapAdmission(res.recordset[0]) : null;
  }

  async createAdmission(input: {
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
  }): Promise<IpdAdmissionRecord> {
    const createdId = await withSqlTransaction(async (tx) => {
      // Lock target bed to prevent concurrent double-allocation
      const bedRes = await tx
        .request()
        .input("BedId", sql.UniqueIdentifier, input.bedId)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`
          SELECT Id, WardId, Status, IsActive
          FROM dbo.IpdBeds WITH (UPDLOCK, ROWLOCK)
          WHERE Id = @BedId AND ClinicId = @ClinicId
        `);
      const bed = bedRes.recordset[0];
      if (!bed || !bed.IsActive || bed.Status !== "AVAILABLE") {
        throw new AppError("Selected bed is not available.", "BED_UNAVAILABLE", 409);
      }

      const year = input.admittedAt.getUTCFullYear();
      const seqRes = await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("BusinessYear", sql.Int, year)
        .query(`
          MERGE dbo.IpdAdmissionCounters WITH (HOLDLOCK) AS target
          USING (SELECT @ClinicId AS ClinicId, @BusinessYear AS BusinessYear) AS src
          ON target.ClinicId = src.ClinicId AND target.BusinessYear = src.BusinessYear
          WHEN MATCHED THEN UPDATE SET LastSeq = target.LastSeq + 1, UpdatedAt = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN INSERT (ClinicId, BusinessYear, LastSeq) VALUES (@ClinicId, @BusinessYear, 1)
          OUTPUT INSERTED.LastSeq;
        `);
      const seq = Number(seqRes.recordset[0].LastSeq);
      const admNumber = generateAdmissionNumber(year, seq);

      const ins = await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("AdmissionNumber", sql.NVarChar(40), admNumber)
        .input("PatientId", sql.UniqueIdentifier, input.patientId)
        .input("AdmittingDoctorId", sql.UniqueIdentifier, input.admittingDoctorId)
        .input("CurrentWardId", sql.UniqueIdentifier, input.wardId)
        .input("CurrentBedId", sql.UniqueIdentifier, input.bedId)
        .input("AdmissionType", sql.NVarChar(24), input.admissionType)
        .input("AdmittedAt", sql.DateTime2(3), input.admittedAt)
        .input("AdmissionReason", sql.NVarChar(500), input.admissionReason)
        .input("ProvisionalDiagnosis", sql.NVarChar(1000), input.provisionalDiagnosis)
        .input("InitialObservations", sql.NVarChar(sql.MAX), input.initialObservations)
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.IpdAdmissions (
            ClinicId, AdmissionNumber, PatientId, AdmittingDoctorId, CurrentWardId, CurrentBedId,
            AdmissionType, Status, AdmittedAt, AdmissionReason, ProvisionalDiagnosis, InitialObservations, CreatedBy
          )
          OUTPUT INSERTED.Id
          VALUES (
            @ClinicId, @AdmissionNumber, @PatientId, @AdmittingDoctorId, @CurrentWardId, @CurrentBedId,
            @AdmissionType, N'ADMITTED', @AdmittedAt, @AdmissionReason, @ProvisionalDiagnosis, @InitialObservations, @CreatedBy
          );
        `);
      const admId = ins.recordset[0].Id as string;

      await tx
        .request()
        .input("BedId", sql.UniqueIdentifier, input.bedId)
        .query(`UPDATE dbo.IpdBeds SET Status = N'OCCUPIED', UpdatedAt = SYSUTCDATETIME() WHERE Id = @BedId`);

      await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("AdmissionId", sql.UniqueIdentifier, admId)
        .input("WardId", sql.UniqueIdentifier, input.wardId)
        .input("BedId", sql.UniqueIdentifier, input.bedId)
        .input("OccupiedAt", sql.DateTime2(3), input.admittedAt)
        .input("RecordedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.IpdBedOccupancyHistory (ClinicId, AdmissionId, WardId, BedId, OccupiedAt, Reason, RecordedBy)
          VALUES (@ClinicId, @AdmissionId, @WardId, @BedId, @OccupiedAt, N'Initial admission', @RecordedBy);
        `);

      return admId;
    });

    const created = await this.findAdmissionById(input.clinicId, createdId);
    if (!created) throw new AppError("Admission lookup failed after insert.", "INTERNAL", 500);
    return created;
  }

  async updateAdmissionStatus(
    clinicId: string,
    admissionId: string,
    status: AdmissionStatus,
    cancellationReason?: string,
  ): Promise<IpdAdmissionRecord | null> {
    await withSqlTransaction(async (tx) => {
      const admRes = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, admissionId)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .query(`SELECT CurrentBedId, Status FROM dbo.IpdAdmissions WHERE Id = @Id AND ClinicId = @ClinicId`);
      const row = admRes.recordset[0];
      if (!row) return;

      await tx
        .request()
        .input("Id", sql.UniqueIdentifier, admissionId)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .input("Status", sql.NVarChar(24), status)
        .input("CancellationReason", sql.NVarChar(500), cancellationReason ?? null)
        .query(`
          UPDATE dbo.IpdAdmissions
          SET Status = @Status,
              CancellationReason = COALESCE(@CancellationReason, CancellationReason),
              UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @Id AND ClinicId = @ClinicId
        `);

      if (status === "CANCELLED" || status === "DISCHARGED") {
        await tx
          .request()
          .input("BedId", sql.UniqueIdentifier, row.CurrentBedId)
          .query(`UPDATE dbo.IpdBeds SET Status = N'AVAILABLE', UpdatedAt = SYSUTCDATETIME() WHERE Id = @BedId`);
        await tx
          .request()
          .input("AdmissionId", sql.UniqueIdentifier, admissionId)
          .query(`
            UPDATE dbo.IpdBedOccupancyHistory
            SET ReleasedAt = SYSUTCDATETIME()
            WHERE AdmissionId = @AdmissionId AND ReleasedAt IS NULL
          `);
      }
    });
    return this.findAdmissionById(clinicId, admissionId);
  }

  async listObservations(clinicId: string, admissionId: string): Promise<IpdObservationRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, admissionId)
      .query(`
        SELECT * FROM dbo.IpdObservations
        WHERE ClinicId = @ClinicId AND AdmissionId = @AdmissionId
        ORDER BY ObservedAt DESC
      `);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      observedAt: new Date(r.ObservedAt),
      bpSystolic: r.BpSystolic ?? null,
      bpDiastolic: r.BpDiastolic ?? null,
      pulseRate: r.PulseRate ?? null,
      temperatureC: r.TemperatureC !== null ? Number(r.TemperatureC) : null,
      respiratoryRate: r.RespiratoryRate ?? null,
      spo2: r.SpO2 ?? null,
      heightCm: r.HeightCm !== null ? Number(r.HeightCm) : null,
      weightKg: r.WeightKg !== null ? Number(r.WeightKg) : null,
      bloodGlucoseMgDl: r.BloodGlucoseMgDl !== null ? Number(r.BloodGlucoseMgDl) : null,
      observations: r.Observations ?? null,
      recordedBy: r.RecordedBy,
      createdAt: new Date(r.CreatedAt),
    }));
  }

  async createObservation(input: {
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
  }): Promise<IpdObservationRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("ObservedAt", sql.DateTime2(3), input.observedAt)
      .input("BpSystolic", sql.SmallInt, input.bpSystolic)
      .input("BpDiastolic", sql.SmallInt, input.bpDiastolic)
      .input("PulseRate", sql.SmallInt, input.pulseRate)
      .input("TemperatureC", sql.Decimal(5, 2), input.temperatureC)
      .input("RespiratoryRate", sql.SmallInt, input.respiratoryRate)
      .input("SpO2", sql.TinyInt, input.spo2)
      .input("HeightCm", sql.Decimal(6, 2), input.heightCm)
      .input("WeightKg", sql.Decimal(6, 2), input.weightKg)
      .input("BloodGlucoseMgDl", sql.Decimal(6, 2), input.bloodGlucoseMgDl)
      .input("Observations", sql.NVarChar(sql.MAX), input.observations)
      .input("RecordedBy", sql.UniqueIdentifier, input.recordedBy)
      .query(`
        INSERT INTO dbo.IpdObservations (
          ClinicId, AdmissionId, PatientId, ObservedAt, BpSystolic, BpDiastolic, PulseRate,
          TemperatureC, RespiratoryRate, SpO2, HeightCm, WeightKg, BloodGlucoseMgDl, Observations, RecordedBy
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClinicId, @AdmissionId, @PatientId, @ObservedAt, @BpSystolic, @BpDiastolic, @PulseRate,
          @TemperatureC, @RespiratoryRate, @SpO2, @HeightCm, @WeightKg, @BloodGlucoseMgDl, @Observations, @RecordedBy
        );
      `);
    const r = res.recordset[0];
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      observedAt: new Date(r.ObservedAt),
      bpSystolic: r.BpSystolic ?? null,
      bpDiastolic: r.BpDiastolic ?? null,
      pulseRate: r.PulseRate ?? null,
      temperatureC: r.TemperatureC !== null ? Number(r.TemperatureC) : null,
      respiratoryRate: r.RespiratoryRate ?? null,
      spo2: r.SpO2 ?? null,
      heightCm: r.HeightCm !== null ? Number(r.HeightCm) : null,
      weightKg: r.WeightKg !== null ? Number(r.WeightKg) : null,
      bloodGlucoseMgDl: r.BloodGlucoseMgDl !== null ? Number(r.BloodGlucoseMgDl) : null,
      observations: r.Observations ?? null,
      recordedBy: r.RecordedBy,
      createdAt: new Date(r.CreatedAt),
    };
  }

  async listNotes(clinicId: string, admissionId: string): Promise<IpdProgressNoteRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, admissionId)
      .query(`
        SELECT * FROM dbo.IpdProgressNotes
        WHERE ClinicId = @ClinicId AND AdmissionId = @AdmissionId
        ORDER BY RecordedAt DESC
      `);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      noteType: r.NoteType as IpdNoteType,
      noteText: r.NoteText,
      clinicalInstructions: r.ClinicalInstructions ?? null,
      status: r.Status as "DRAFT" | "COMPLETED",
      version: Number(r.Version),
      authorId: r.AuthorId,
      recordedAt: new Date(r.RecordedAt),
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    }));
  }

  async createNote(input: {
    clinicId: string;
    admissionId: string;
    patientId: string;
    noteType: IpdNoteType;
    noteText: string;
    clinicalInstructions: string | null;
    status: "DRAFT" | "COMPLETED";
    authorId: string;
    recordedAt: Date;
  }): Promise<IpdProgressNoteRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("NoteType", sql.NVarChar(24), input.noteType)
      .input("NoteText", sql.NVarChar(sql.MAX), input.noteText)
      .input("ClinicalInstructions", sql.NVarChar(sql.MAX), input.clinicalInstructions)
      .input("Status", sql.NVarChar(20), input.status)
      .input("AuthorId", sql.UniqueIdentifier, input.authorId)
      .input("RecordedAt", sql.DateTime2(3), input.recordedAt)
      .query(`
        INSERT INTO dbo.IpdProgressNotes (
          ClinicId, AdmissionId, PatientId, NoteType, NoteText, ClinicalInstructions, Status, AuthorId, RecordedAt
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClinicId, @AdmissionId, @PatientId, @NoteType, @NoteText, @ClinicalInstructions, @Status, @AuthorId, @RecordedAt
        );
      `);
    const r = res.recordset[0];
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      noteType: r.NoteType as IpdNoteType,
      noteText: r.NoteText,
      clinicalInstructions: r.ClinicalInstructions ?? null,
      status: r.Status as "DRAFT" | "COMPLETED",
      version: Number(r.Version),
      authorId: r.AuthorId,
      recordedAt: new Date(r.RecordedAt),
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    };
  }

  async amendNote(input: {
    clinicId: string;
    noteId: string;
    noteText: string;
    clinicalInstructions: string | null;
    reason: string;
    editedBy: string;
  }): Promise<IpdProgressNoteRecord | null> {
    return withSqlTransaction(async (tx) => {
      const existingRes = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, input.noteId)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`SELECT * FROM dbo.IpdProgressNotes WHERE Id = @Id AND ClinicId = @ClinicId`);
      const existing = existingRes.recordset[0];
      if (!existing) return null;

      await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("NoteId", sql.UniqueIdentifier, input.noteId)
        .input("PreviousNoteText", sql.NVarChar(sql.MAX), existing.NoteText)
        .input("PreviousVersion", sql.Int, Number(existing.Version))
        .input("Reason", sql.NVarChar(500), input.reason)
        .input("EditedBy", sql.UniqueIdentifier, input.editedBy)
        .query(`
          INSERT INTO dbo.IpdProgressNoteRevisions (ClinicId, NoteId, PreviousNoteText, PreviousVersion, Reason, EditedBy)
          VALUES (@ClinicId, @NoteId, @PreviousNoteText, @PreviousVersion, @Reason, @EditedBy);
        `);

      const upd = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, input.noteId)
        .input("NoteText", sql.NVarChar(sql.MAX), input.noteText)
        .input("ClinicalInstructions", sql.NVarChar(sql.MAX), input.clinicalInstructions)
        .query(`
          UPDATE dbo.IpdProgressNotes
          SET NoteText = @NoteText,
              ClinicalInstructions = @ClinicalInstructions,
              Version = Version + 1,
              UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.*
          WHERE Id = @Id
        `);
      const r = upd.recordset[0];
      return {
        id: r.Id,
        clinicId: r.ClinicId,
        admissionId: r.AdmissionId,
        patientId: r.PatientId,
        noteType: r.NoteType as IpdNoteType,
        noteText: r.NoteText,
        clinicalInstructions: r.ClinicalInstructions ?? null,
        status: r.Status as "DRAFT" | "COMPLETED",
        version: Number(r.Version),
        authorId: r.AuthorId,
        recordedAt: new Date(r.RecordedAt),
        createdAt: new Date(r.CreatedAt),
        updatedAt: new Date(r.UpdatedAt),
      };
    });
  }

  private mapOrder(r: Record<string, unknown>): IpdMedicineOrderRecord {
    return {
      id: String(r.Id),
      clinicId: String(r.ClinicId),
      admissionId: String(r.AdmissionId),
      patientId: String(r.PatientId),
      medicineId: String(r.MedicineId),
      medicineNameSnapshot: String(r.MedicineNameSnapshot),
      strengthSnapshot: r.StrengthSnapshot ? String(r.StrengthSnapshot) : null,
      dosageFormSnapshot: String(r.DosageFormSnapshot),
      dose: String(r.Dose),
      route: String(r.Route),
      frequencyType: r.FrequencyType as OrderFrequencyType,
      intervalHours: r.IntervalHours !== null && r.IntervalHours !== undefined ? Number(r.IntervalHours) : null,
      scheduledTimes: parseStringArray(r.ScheduledTimesJson as string | null),
      startAt: new Date(r.StartAt as string),
      endAt: r.EndAt ? new Date(r.EndAt as string) : null,
      durationText: r.DurationText ? String(r.DurationText) : null,
      mealTiming: r.MealTiming ? String(r.MealTiming) : null,
      specialInstructions: r.SpecialInstructions ? String(r.SpecialInstructions) : null,
      prescribingDoctorId: String(r.PrescribingDoctorId),
      status: r.Status as MedicineOrderStatus,
      discontinuationReason: r.DiscontinuationReason ? String(r.DiscontinuationReason) : null,
      discontinuedAt: r.DiscontinuedAt ? new Date(r.DiscontinuedAt as string) : null,
      discontinuedBy: r.DiscontinuedBy ? String(r.DiscontinuedBy) : null,
      createdAt: new Date(r.CreatedAt as string),
      updatedAt: new Date(r.UpdatedAt as string),
    };
  }

  async listMedicineOrders(
    clinicId: string,
    admissionId?: string,
  ): Promise<IpdMedicineOrderRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    let where = "WHERE ClinicId = @ClinicId";
    if (admissionId) {
      req.input("AdmissionId", sql.UniqueIdentifier, admissionId);
      where += " AND AdmissionId = @AdmissionId";
    }
    const res = await req.query(`SELECT * FROM dbo.IpdMedicineOrders ${where} ORDER BY CreatedAt DESC`);
    return res.recordset.map((r) => this.mapOrder(r));
  }

  async findMedicineOrderById(
    clinicId: string,
    orderId: string,
  ): Promise<IpdMedicineOrderRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, orderId)
      .query(`SELECT * FROM dbo.IpdMedicineOrders WHERE ClinicId = @ClinicId AND Id = @Id`);
    return res.recordset[0] ? this.mapOrder(res.recordset[0]) : null;
  }

  async createMedicineOrder(input: {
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
  }): Promise<IpdMedicineOrderRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("MedicineId", sql.UniqueIdentifier, input.medicineId)
      .input("MedicineNameSnapshot", sql.NVarChar(160), input.medicineNameSnapshot)
      .input("StrengthSnapshot", sql.NVarChar(80), input.strengthSnapshot)
      .input("DosageFormSnapshot", sql.NVarChar(40), input.dosageFormSnapshot)
      .input("Dose", sql.NVarChar(80), input.dose)
      .input("Route", sql.NVarChar(40), input.route)
      .input("FrequencyType", sql.NVarChar(24), input.frequencyType)
      .input("IntervalHours", sql.SmallInt, input.intervalHours)
      .input("ScheduledTimesJson", sql.NVarChar(500), JSON.stringify(input.scheduledTimes))
      .input("StartAt", sql.DateTime2(3), input.startAt)
      .input("EndAt", sql.DateTime2(3), input.endAt)
      .input("DurationText", sql.NVarChar(80), input.durationText)
      .input("MealTiming", sql.NVarChar(40), input.mealTiming)
      .input("SpecialInstructions", sql.NVarChar(500), input.specialInstructions)
      .input("PrescribingDoctorId", sql.UniqueIdentifier, input.prescribingDoctorId)
      .input("Status", sql.NVarChar(24), input.status)
      .query(`
        INSERT INTO dbo.IpdMedicineOrders (
          ClinicId, AdmissionId, PatientId, MedicineId, MedicineNameSnapshot, StrengthSnapshot,
          DosageFormSnapshot, Dose, Route, FrequencyType, IntervalHours, ScheduledTimesJson,
          StartAt, EndAt, DurationText, MealTiming, SpecialInstructions, PrescribingDoctorId, Status
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClinicId, @AdmissionId, @PatientId, @MedicineId, @MedicineNameSnapshot, @StrengthSnapshot,
          @DosageFormSnapshot, @Dose, @Route, @FrequencyType, @IntervalHours, @ScheduledTimesJson,
          @StartAt, @EndAt, @DurationText, @MealTiming, @SpecialInstructions, @PrescribingDoctorId, @Status
        );
      `);
    return this.mapOrder(res.recordset[0]);
  }

  async discontinueMedicineOrder(input: {
    clinicId: string;
    orderId: string;
    reason: string;
    discontinuedBy: string;
  }): Promise<IpdMedicineOrderRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("Id", sql.UniqueIdentifier, input.orderId)
      .input("Reason", sql.NVarChar(500), input.reason)
      .input("DiscontinuedBy", sql.UniqueIdentifier, input.discontinuedBy)
      .query(`
        UPDATE dbo.IpdMedicineOrders
        SET Status = N'DISCONTINUED',
            DiscontinuationReason = @Reason,
            DiscontinuedAt = SYSUTCDATETIME(),
            DiscontinuedBy = @DiscontinuedBy,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND Id = @Id
      `);
    return res.recordset[0] ? this.mapOrder(res.recordset[0]) : null;
  }

  async listAdministrations(
    clinicId: string,
    filter?: { orderId?: string; admissionId?: string },
  ): Promise<IpdMedicationAdministrationRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const clauses = ["ClinicId = @ClinicId"];
    if (filter?.orderId) {
      req.input("OrderId", sql.UniqueIdentifier, filter.orderId);
      clauses.push("OrderId = @OrderId");
    }
    if (filter?.admissionId) {
      req.input("AdmissionId", sql.UniqueIdentifier, filter.admissionId);
      clauses.push("AdmissionId = @AdmissionId");
    }
    const res = await req.query(`
      SELECT * FROM dbo.IpdMedicationAdministrations
      WHERE ${clauses.join(" AND ")}
      ORDER BY ScheduledAt DESC
    `);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      scheduleId: r.ScheduleId ?? null,
      orderId: r.OrderId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      scheduledAt: new Date(r.ScheduledAt),
      administeredAt: r.AdministeredAt ? new Date(r.AdministeredAt) : null,
      doseAdministered: r.DoseAdministered,
      route: r.Route,
      status: r.Status as MarStatus,
      reason: r.Reason ?? null,
      notes: r.Notes ?? null,
      supplySource: r.SupplySource as "IN_CLINIC" | "EXTERNAL",
      stockBatchId: r.StockBatchId ?? null,
      stockMovementId: r.StockMovementId ?? null,
      administeredBy: r.AdministeredBy,
      createdAt: new Date(r.CreatedAt),
    }));
  }

  async recordAdministration(input: {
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
  }): Promise<IpdMedicationAdministrationRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("ScheduleId", sql.UniqueIdentifier, input.scheduleId)
      .input("OrderId", sql.UniqueIdentifier, input.orderId)
      .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("ScheduledAt", sql.DateTime2(3), input.scheduledAt)
      .input("AdministeredAt", sql.DateTime2(3), input.administeredAt)
      .input("DoseAdministered", sql.NVarChar(80), input.doseAdministered)
      .input("Route", sql.NVarChar(40), input.route)
      .input("Status", sql.NVarChar(24), input.status)
      .input("Reason", sql.NVarChar(500), input.reason)
      .input("Notes", sql.NVarChar(500), input.notes)
      .input("SupplySource", sql.NVarChar(20), input.supplySource)
      .input("StockBatchId", sql.UniqueIdentifier, input.stockBatchId)
      .input("StockMovementId", sql.UniqueIdentifier, input.stockMovementId)
      .input("AdministeredBy", sql.UniqueIdentifier, input.administeredBy)
      .query(`
        INSERT INTO dbo.IpdMedicationAdministrations (
          ClinicId, ScheduleId, OrderId, AdmissionId, PatientId, ScheduledAt, AdministeredAt,
          DoseAdministered, Route, Status, Reason, Notes, SupplySource, StockBatchId, StockMovementId, AdministeredBy
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClinicId, @ScheduleId, @OrderId, @AdmissionId, @PatientId, @ScheduledAt, @AdministeredAt,
          @DoseAdministered, @Route, @Status, @Reason, @Notes, @SupplySource, @StockBatchId, @StockMovementId, @AdministeredBy
        );
      `);
    const r = res.recordset[0];
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      scheduleId: r.ScheduleId ?? null,
      orderId: r.OrderId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      scheduledAt: new Date(r.ScheduledAt),
      administeredAt: r.AdministeredAt ? new Date(r.AdministeredAt) : null,
      doseAdministered: r.DoseAdministered,
      route: r.Route,
      status: r.Status as MarStatus,
      reason: r.Reason ?? null,
      notes: r.Notes ?? null,
      supplySource: r.SupplySource as "IN_CLINIC" | "EXTERNAL",
      stockBatchId: r.StockBatchId ?? null,
      stockMovementId: r.StockMovementId ?? null,
      administeredBy: r.AdministeredBy,
      createdAt: new Date(r.CreatedAt),
    };
  }

  async listTransfers(clinicId: string, admissionId?: string): Promise<IpdTransferRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    let where = "WHERE ClinicId = @ClinicId";
    if (admissionId) {
      req.input("AdmissionId", sql.UniqueIdentifier, admissionId);
      where += " AND AdmissionId = @AdmissionId";
    }
    const res = await req.query(`SELECT * FROM dbo.IpdTransfers ${where} ORDER BY TransferredAt DESC`);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      fromWardId: r.FromWardId,
      fromBedId: r.FromBedId,
      toWardId: r.ToWardId,
      toBedId: r.ToBedId,
      transferredAt: new Date(r.TransferredAt),
      reason: r.Reason,
      transferredBy: r.TransferredBy,
      createdAt: new Date(r.CreatedAt),
    }));
  }

  async createTransfer(input: {
    clinicId: string;
    admissionId: string;
    toWardId: string;
    toBedId: string;
    transferredAt: Date;
    reason: string;
    transferredBy: string;
  }): Promise<IpdTransferRecord> {
    return withSqlTransaction(async (tx) => {
      const admRes = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, input.admissionId)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`
          SELECT CurrentWardId, CurrentBedId, Status
          FROM dbo.IpdAdmissions WITH (UPDLOCK, ROWLOCK)
          WHERE Id = @Id AND ClinicId = @ClinicId
        `);
      const adm = admRes.recordset[0];
      if (!adm) throw new AppError("Admission not found.", "ADMISSION_NOT_FOUND", 404);

      const bedRes = await tx
        .request()
        .input("BedId", sql.UniqueIdentifier, input.toBedId)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`
          SELECT Id, Status, IsActive FROM dbo.IpdBeds WITH (UPDLOCK, ROWLOCK)
          WHERE Id = @BedId AND ClinicId = @ClinicId
        `);
      const destBed = bedRes.recordset[0];
      if (!destBed || !destBed.IsActive || destBed.Status !== "AVAILABLE") {
        throw new AppError("Destination bed is not available.", "BED_UNAVAILABLE", 409);
      }

      // Release old bed & occupy new bed atomically
      await tx
        .request()
        .input("OldBedId", sql.UniqueIdentifier, adm.CurrentBedId)
        .query(`UPDATE dbo.IpdBeds SET Status = N'AVAILABLE', UpdatedAt = SYSUTCDATETIME() WHERE Id = @OldBedId`);
      await tx
        .request()
        .input("NewBedId", sql.UniqueIdentifier, input.toBedId)
        .query(`UPDATE dbo.IpdBeds SET Status = N'OCCUPIED', UpdatedAt = SYSUTCDATETIME() WHERE Id = @NewBedId`);

      await tx
        .request()
        .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
        .input("ReleasedAt", sql.DateTime2(3), input.transferredAt)
        .query(`
          UPDATE dbo.IpdBedOccupancyHistory
          SET ReleasedAt = @ReleasedAt
          WHERE AdmissionId = @AdmissionId AND ReleasedAt IS NULL
        `);

      await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
        .input("WardId", sql.UniqueIdentifier, input.toWardId)
        .input("BedId", sql.UniqueIdentifier, input.toBedId)
        .input("OccupiedAt", sql.DateTime2(3), input.transferredAt)
        .input("Reason", sql.NVarChar(300), input.reason)
        .input("RecordedBy", sql.UniqueIdentifier, input.transferredBy)
        .query(`
          INSERT INTO dbo.IpdBedOccupancyHistory (ClinicId, AdmissionId, WardId, BedId, OccupiedAt, Reason, RecordedBy)
          VALUES (@ClinicId, @AdmissionId, @WardId, @BedId, @OccupiedAt, @Reason, @RecordedBy);
        `);

      await tx
        .request()
        .input("Id", sql.UniqueIdentifier, input.admissionId)
        .input("WardId", sql.UniqueIdentifier, input.toWardId)
        .input("BedId", sql.UniqueIdentifier, input.toBedId)
        .query(`
          UPDATE dbo.IpdAdmissions
          SET CurrentWardId = @WardId, CurrentBedId = @BedId, UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @Id
        `);

      const trf = await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
        .input("FromWardId", sql.UniqueIdentifier, adm.CurrentWardId)
        .input("FromBedId", sql.UniqueIdentifier, adm.CurrentBedId)
        .input("ToWardId", sql.UniqueIdentifier, input.toWardId)
        .input("ToBedId", sql.UniqueIdentifier, input.toBedId)
        .input("TransferredAt", sql.DateTime2(3), input.transferredAt)
        .input("Reason", sql.NVarChar(500), input.reason)
        .input("TransferredBy", sql.UniqueIdentifier, input.transferredBy)
        .query(`
          INSERT INTO dbo.IpdTransfers (
            ClinicId, AdmissionId, FromWardId, FromBedId, ToWardId, ToBedId, TransferredAt, Reason, TransferredBy
          )
          OUTPUT INSERTED.*
          VALUES (
            @ClinicId, @AdmissionId, @FromWardId, @FromBedId, @ToWardId, @ToBedId, @TransferredAt, @Reason, @TransferredBy
          );
        `);
      const r = trf.recordset[0];
      return {
        id: r.Id,
        clinicId: r.ClinicId,
        admissionId: r.AdmissionId,
        fromWardId: r.FromWardId,
        fromBedId: r.FromBedId,
        toWardId: r.ToWardId,
        toBedId: r.ToBedId,
        transferredAt: new Date(r.TransferredAt),
        reason: r.Reason,
        transferredBy: r.TransferredBy,
        createdAt: new Date(r.CreatedAt),
      };
    });
  }

  async getDischargeSummary(
    clinicId: string,
    admissionId: string,
  ): Promise<IpdDischargeSummaryRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, admissionId)
      .query(`SELECT * FROM dbo.IpdDischargeSummaries WHERE ClinicId = @ClinicId AND AdmissionId = @AdmissionId`);
    const r = res.recordset[0];
    if (!r) return null;
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      dischargedAt: new Date(r.DischargedAt),
      dischargeStatus: r.DischargeStatus as DischargeStatus,
      finalDiagnosis: r.FinalDiagnosis,
      summaryText: r.SummaryText,
      treatmentProvided: r.TreatmentProvided ?? null,
      proceduresText: r.ProceduresText ?? null,
      dischargeMedicines: r.DischargeMedicines ?? null,
      followUpInstructions: r.FollowUpInstructions ?? null,
      languageCode: r.LanguageCode as "en" | "hi" | "mr" | "kn",
      dischargingDoctorId: r.DischargingDoctorId,
      outstandingBalance: Number(r.OutstandingBalance),
      version: Number(r.Version),
      amendmentReason: r.AmendmentReason ?? null,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
    };
  }

  async createOrAmendDischarge(input: {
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
  }): Promise<IpdDischargeSummaryRecord> {
    await withSqlTransaction(async (tx) => {
      const existing = await tx
        .request()
        .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
        .query(`SELECT Id, Version FROM dbo.IpdDischargeSummaries WHERE AdmissionId = @AdmissionId`);

      if (existing.recordset[0]) {
        await tx
          .request()
          .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
          .input("DischargeStatus", sql.NVarChar(24), input.dischargeStatus)
          .input("FinalDiagnosis", sql.NVarChar(1000), input.finalDiagnosis)
          .input("SummaryText", sql.NVarChar(sql.MAX), input.summaryText)
          .input("TreatmentProvided", sql.NVarChar(sql.MAX), input.treatmentProvided)
          .input("ProceduresText", sql.NVarChar(sql.MAX), input.proceduresText)
          .input("DischargeMedicines", sql.NVarChar(sql.MAX), input.dischargeMedicines)
          .input("FollowUpInstructions", sql.NVarChar(1000), input.followUpInstructions)
          .input("LanguageCode", sql.NVarChar(8), input.languageCode)
          .input("AmendmentReason", sql.NVarChar(500), input.amendmentReason ?? "Amended")
          .query(`
            UPDATE dbo.IpdDischargeSummaries
            SET DischargeStatus = @DischargeStatus,
                FinalDiagnosis = @FinalDiagnosis,
                SummaryText = @SummaryText,
                TreatmentProvided = @TreatmentProvided,
                ProceduresText = @ProceduresText,
                DischargeMedicines = @DischargeMedicines,
                FollowUpInstructions = @FollowUpInstructions,
                LanguageCode = @LanguageCode,
                AmendmentReason = @AmendmentReason,
                Version = Version + 1,
                UpdatedAt = SYSUTCDATETIME()
            WHERE AdmissionId = @AdmissionId
          `);
      } else {
        await tx
          .request()
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
          .input("PatientId", sql.UniqueIdentifier, input.patientId)
          .input("DischargedAt", sql.DateTime2(3), input.dischargedAt)
          .input("DischargeStatus", sql.NVarChar(24), input.dischargeStatus)
          .input("FinalDiagnosis", sql.NVarChar(1000), input.finalDiagnosis)
          .input("SummaryText", sql.NVarChar(sql.MAX), input.summaryText)
          .input("TreatmentProvided", sql.NVarChar(sql.MAX), input.treatmentProvided)
          .input("ProceduresText", sql.NVarChar(sql.MAX), input.proceduresText)
          .input("DischargeMedicines", sql.NVarChar(sql.MAX), input.dischargeMedicines)
          .input("FollowUpInstructions", sql.NVarChar(1000), input.followUpInstructions)
          .input("LanguageCode", sql.NVarChar(8), input.languageCode)
          .input("DischargingDoctorId", sql.UniqueIdentifier, input.dischargingDoctorId)
          .input("OutstandingBalance", sql.Decimal(18, 2), input.outstandingBalance)
          .query(`
            INSERT INTO dbo.IpdDischargeSummaries (
              ClinicId, AdmissionId, PatientId, DischargedAt, DischargeStatus, FinalDiagnosis,
              SummaryText, TreatmentProvided, ProceduresText, DischargeMedicines, FollowUpInstructions,
              LanguageCode, DischargingDoctorId, OutstandingBalance
            )
            VALUES (
              @ClinicId, @AdmissionId, @PatientId, @DischargedAt, @DischargeStatus, @FinalDiagnosis,
              @SummaryText, @TreatmentProvided, @ProceduresText, @DischargeMedicines, @FollowUpInstructions,
              @LanguageCode, @DischargingDoctorId, @OutstandingBalance
            );
          `);

        const admRes = await tx
          .request()
          .input("Id", sql.UniqueIdentifier, input.admissionId)
          .query(`SELECT CurrentBedId FROM dbo.IpdAdmissions WHERE Id = @Id`);
        const bedId = admRes.recordset[0]?.CurrentBedId;

        await tx
          .request()
          .input("Id", sql.UniqueIdentifier, input.admissionId)
          .input("DischargedAt", sql.DateTime2(3), input.dischargedAt)
          .query(`
            UPDATE dbo.IpdAdmissions
            SET Status = N'DISCHARGED', DischargedAt = @DischargedAt, UpdatedAt = SYSUTCDATETIME()
            WHERE Id = @Id
          `);

        if (bedId) {
          await tx
            .request()
            .input("BedId", sql.UniqueIdentifier, bedId)
            .query(`UPDATE dbo.IpdBeds SET Status = N'AVAILABLE', UpdatedAt = SYSUTCDATETIME() WHERE Id = @BedId`);
        }

        await tx
          .request()
          .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
          .input("DischargedAt", sql.DateTime2(3), input.dischargedAt)
          .query(`
            UPDATE dbo.IpdBedOccupancyHistory
            SET ReleasedAt = @DischargedAt
            WHERE AdmissionId = @AdmissionId AND ReleasedAt IS NULL
          `);
      }
    });

    const summary = await this.getDischargeSummary(input.clinicId, input.admissionId);
    if (!summary) throw new AppError("Discharge summary failed to save.", "INTERNAL", 500);
    return summary;
  }

  async listCharges(clinicId: string, admissionId?: string): Promise<IpdChargeRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    let where = "WHERE ClinicId = @ClinicId";
    if (admissionId) {
      req.input("AdmissionId", sql.UniqueIdentifier, admissionId);
      where += " AND AdmissionId = @AdmissionId";
    }
    const res = await req.query(`SELECT * FROM dbo.IpdCharges ${where} ORDER BY ChargeDate DESC, CreatedAt DESC`);
    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      categoryCode: r.CategoryCode as IpdChargeCategoryCode,
      chargeDate: String(r.ChargeDate).slice(0, 10),
      description: r.Description,
      quantity: Number(r.Quantity),
      unitPrice: Number(r.UnitPrice),
      discountAmount: Number(r.DiscountAmount),
      lineTotal: Number(r.LineTotal),
      idempotencyKey: r.IdempotencyKey ?? null,
      invoiceId: r.InvoiceId ?? null,
      createdBy: r.CreatedBy,
      createdAt: new Date(r.CreatedAt),
    }));
  }

  async createCharge(input: {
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
  }): Promise<IpdChargeRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("AdmissionId", sql.UniqueIdentifier, input.admissionId)
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("CategoryCode", sql.NVarChar(32), input.categoryCode)
      .input("ChargeDate", sql.Date, input.chargeDate)
      .input("Description", sql.NVarChar(255), input.description)
      .input("Quantity", sql.Decimal(10, 2), input.quantity)
      .input("UnitPrice", sql.Decimal(18, 2), input.unitPrice)
      .input("DiscountAmount", sql.Decimal(18, 2), input.discountAmount)
      .input("LineTotal", sql.Decimal(18, 2), input.lineTotal)
      .input("IdempotencyKey", sql.NVarChar(120), input.idempotencyKey)
      .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
      .query(`
        INSERT INTO dbo.IpdCharges (
          ClinicId, AdmissionId, PatientId, CategoryCode, ChargeDate, Description,
          Quantity, UnitPrice, DiscountAmount, LineTotal, IdempotencyKey, CreatedBy
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClinicId, @AdmissionId, @PatientId, @CategoryCode, @ChargeDate, @Description,
          @Quantity, @UnitPrice, @DiscountAmount, @LineTotal, @IdempotencyKey, @CreatedBy
        );
      `);
    const r = res.recordset[0];
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      admissionId: r.AdmissionId,
      patientId: r.PatientId,
      categoryCode: r.CategoryCode as IpdChargeCategoryCode,
      chargeDate: String(r.ChargeDate).slice(0, 10),
      description: r.Description,
      quantity: Number(r.Quantity),
      unitPrice: Number(r.UnitPrice),
      discountAmount: Number(r.DiscountAmount),
      lineTotal: Number(r.LineTotal),
      idempotencyKey: r.IdempotencyKey ?? null,
      invoiceId: r.InvoiceId ?? null,
      createdBy: r.CreatedBy,
      createdAt: new Date(r.CreatedAt),
    };
  }

  async getDashboardSummary(
    clinicId: string,
    doctorId?: string,
  ): Promise<IpdDashboardSummary> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const doctorFilter = doctorId ? " AND AdmittingDoctorId = @DoctorId" : "";
    if (doctorId) req.input("DoctorId", sql.UniqueIdentifier, doctorId);

    const res = await req.query(`
      SELECT
        (SELECT COUNT(1) FROM dbo.IpdAdmissions WHERE ClinicId = @ClinicId AND Status IN (N'ADMITTED', N'UNDER_TREATMENT', N'READY_FOR_DISCHARGE')${doctorFilter}) AS CurrentAdmissions,
        (SELECT COUNT(1) FROM dbo.IpdBeds WHERE ClinicId = @ClinicId AND IsActive = 1 AND Status = N'AVAILABLE') AS AvailableBeds,
        (SELECT COUNT(1) FROM dbo.IpdBeds WHERE ClinicId = @ClinicId AND IsActive = 1 AND Status = N'OCCUPIED') AS OccupiedBeds,
        (SELECT COUNT(1) FROM dbo.IpdAdmissions WHERE ClinicId = @ClinicId AND CAST(AdmittedAt AS DATE) = CAST(SYSUTCDATETIME() AS DATE)${doctorFilter}) AS AdmissionsToday,
        (SELECT COUNT(1) FROM dbo.IpdAdmissions WHERE ClinicId = @ClinicId AND DischargedAt IS NOT NULL AND CAST(DischargedAt AS DATE) = CAST(SYSUTCDATETIME() AS DATE)${doctorFilter}) AS DischargesToday,
        (SELECT COUNT(1) FROM dbo.IpdAdmissions WHERE ClinicId = @ClinicId AND Status = N'READY_FOR_DISCHARGE'${doctorFilter}) AS PendingDischarges,
        (SELECT COUNT(1) FROM dbo.IpdAdministrationSchedules WHERE ClinicId = @ClinicId AND Status = N'SCHEDULED' AND CAST(ScheduledAt AS DATE) = CAST(SYSUTCDATETIME() AS DATE)) AS ScheduledDosesToday,
        (SELECT COUNT(1) FROM dbo.IpdMedicationAdministrations WHERE ClinicId = @ClinicId AND Status = N'MISSED' AND CAST(ScheduledAt AS DATE) = CAST(SYSUTCDATETIME() AS DATE)) AS MissedDosesToday,
        (SELECT COALESCE(SUM(LineTotal), 0) FROM dbo.IpdCharges WHERE ClinicId = @ClinicId AND InvoiceId IS NULL) AS OutstandingBalance;
    `);
    const r = res.recordset[0];
    return {
      currentAdmissions: Number(r.CurrentAdmissions ?? 0),
      availableBeds: Number(r.AvailableBeds ?? 0),
      occupiedBeds: Number(r.OccupiedBeds ?? 0),
      admissionsToday: Number(r.AdmissionsToday ?? 0),
      dischargesToday: Number(r.DischargesToday ?? 0),
      pendingDischarges: Number(r.PendingDischarges ?? 0),
      scheduledDosesToday: Number(r.ScheduledDosesToday ?? 0),
      missedDosesToday: Number(r.MissedDosesToday ?? 0),
      outstandingBalance: Number(r.OutstandingBalance ?? 0),
    };
  }
}
