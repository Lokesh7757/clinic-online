/*
 * Phase 4 SQL Server Express Schema Migration
 * IPD (In-Patient Department): Wards, Beds, Admissions, Bed Occupancy History,
 * Clinical Observations, Progress Notes & Revisions, Recurring Medicine Orders,
 * Administration Schedules, MAR, Transfers, Discharge Summaries, Charge Categories & Charges.
 *
 * Target: Microsoft SQL Server 2019+ / Express
 * Depends on: 001_phase1_schema.sql, 004_phase2_schema.sql, 006_phase3_localization.sql
 *
 * Conventions:
 * - All timestamps are UTC DATETIME2(3).
 * - All monetary amounts use DECIMAL(18, 2).
 * - Soft-deactivation (IsActive BIT) preserves historical records.
 * - Completed clinical notes and discharge summaries preserve revision history.
 */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
 * 1. Wards & Beds
 * ============================================================ */
IF OBJECT_ID(N'dbo.IpdWards', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdWards (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdWards PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdWards_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    WardName        NVARCHAR(120)    NOT NULL,
    WardType        NVARCHAR(40)     NOT NULL,
    Description     NVARCHAR(500)    NULL,
    DefaultBedRate  DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_IpdWards_Rate DEFAULT 0,
    IsActive        BIT              NOT NULL CONSTRAINT DF_IpdWards_IsActive DEFAULT 1,
    CreatedBy       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdWards_CreatedBy FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdWards_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdWards_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_IpdWards_Clinic_Name UNIQUE (ClinicId, WardName),
    CONSTRAINT CK_IpdWards_Type CHECK (
      WardType IN (N'GENERAL', N'SEMI_PRIVATE', N'PRIVATE', N'ICU', N'OBSERVATION', N'ISOLATION', N'OTHER')
    ),
    CONSTRAINT CK_IpdWards_Rate CHECK (DefaultBedRate >= 0)
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdBeds', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdBeds (
    Id        UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdBeds PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBeds_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    WardId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBeds_Wards FOREIGN KEY REFERENCES dbo.IpdWards(Id),
    BedNumber NVARCHAR(40)     NOT NULL,
    DailyRate DECIMAL(18, 2)   NULL,
    Status    NVARCHAR(24)     NOT NULL CONSTRAINT DF_IpdBeds_Status DEFAULT N'AVAILABLE',
    IsActive  BIT              NOT NULL CONSTRAINT DF_IpdBeds_IsActive DEFAULT 1,
    Notes     NVARCHAR(300)    NULL,
    CreatedAt DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdBeds_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdBeds_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_IpdBeds_Ward_Number UNIQUE (ClinicId, WardId, BedNumber),
    CONSTRAINT CK_IpdBeds_Status CHECK (Status IN (N'AVAILABLE', N'OCCUPIED', N'MAINTENANCE', N'INACTIVE')),
    CONSTRAINT CK_IpdBeds_Rate CHECK (DailyRate IS NULL OR DailyRate >= 0)
  );
END;
GO

/* ============================================================
 * 2. IPD Admissions & Bed Occupancy History
 * ============================================================ */
IF OBJECT_ID(N'dbo.IpdAdmissionCounters', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdAdmissionCounters (
    ClinicId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdmCounters_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    BusinessYear INT              NOT NULL,
    LastSeq      INT              NOT NULL CONSTRAINT DF_IpdAdmCounters_LastSeq DEFAULT 0,
    UpdatedAt    DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdAdmCounters_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_IpdAdmissionCounters PRIMARY KEY (ClinicId, BusinessYear)
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdAdmissions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdAdmissions (
    Id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdAdmissions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdm_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionNumber      NVARCHAR(40)     NOT NULL,
    PatientId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdm_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    AdmittingDoctorId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdm_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    CurrentWardId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdm_Wards FOREIGN KEY REFERENCES dbo.IpdWards(Id),
    CurrentBedId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdm_Beds FOREIGN KEY REFERENCES dbo.IpdBeds(Id),
    AdmissionType        NVARCHAR(24)     NOT NULL,
    Status               NVARCHAR(24)     NOT NULL CONSTRAINT DF_IpdAdm_Status DEFAULT N'ADMITTED',
    AdmittedAt           DATETIME2(3)     NOT NULL,
    DischargedAt         DATETIME2(3)     NULL,
    AdmissionReason      NVARCHAR(500)    NOT NULL,
    ProvisionalDiagnosis NVARCHAR(1000)   NULL,
    InitialObservations  NVARCHAR(MAX)    NULL,
    CancellationReason   NVARCHAR(500)    NULL,
    CreatedBy            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdm_CreatedBy FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt            DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdAdm_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt            DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdAdm_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_IpdAdmissions_Clinic_Number UNIQUE (ClinicId, AdmissionNumber),
    CONSTRAINT CK_IpdAdmissions_Type CHECK (AdmissionType IN (N'PLANNED', N'EMERGENCY')),
    CONSTRAINT CK_IpdAdmissions_Status CHECK (
      Status IN (N'ADMITTED', N'UNDER_TREATMENT', N'READY_FOR_DISCHARGE', N'DISCHARGED', N'CANCELLED')
    )
  );
END;
GO

/* Filtered unique indexes enforcing business invariants */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_IpdAdmissions_ActivePatient' AND object_id = OBJECT_ID(N'dbo.IpdAdmissions'))
  CREATE UNIQUE INDEX UX_IpdAdmissions_ActivePatient
    ON dbo.IpdAdmissions (ClinicId, PatientId)
    WHERE Status IN (N'ADMITTED', N'UNDER_TREATMENT', N'READY_FOR_DISCHARGE');
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_IpdAdmissions_ActiveBed' AND object_id = OBJECT_ID(N'dbo.IpdAdmissions'))
  CREATE UNIQUE INDEX UX_IpdAdmissions_ActiveBed
    ON dbo.IpdAdmissions (ClinicId, CurrentBedId)
    WHERE Status IN (N'ADMITTED', N'UNDER_TREATMENT', N'READY_FOR_DISCHARGE');
GO

IF OBJECT_ID(N'dbo.IpdBedOccupancyHistory', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdBedOccupancyHistory (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdBedOcc PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBedOcc_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBedOcc_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    WardId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBedOcc_Wards FOREIGN KEY REFERENCES dbo.IpdWards(Id),
    BedId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBedOcc_Beds FOREIGN KEY REFERENCES dbo.IpdBeds(Id),
    OccupiedAt  DATETIME2(3)     NOT NULL,
    ReleasedAt  DATETIME2(3)     NULL,
    Reason      NVARCHAR(300)    NULL,
    RecordedBy  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdBedOcc_Users FOREIGN KEY REFERENCES dbo.Users(Id)
  );
END;
GO

/* ============================================================
 * 3. Daily Clinical Monitoring (Observations & Progress Notes)
 * ============================================================ */
IF OBJECT_ID(N'dbo.IpdObservations', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdObservations (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdObs PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdObs_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdObs_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    PatientId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdObs_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    ObservedAt      DATETIME2(3)     NOT NULL,
    BpSystolic      SMALLINT         NULL,
    BpDiastolic     SMALLINT         NULL,
    PulseRate       SMALLINT         NULL,
    TemperatureC    DECIMAL(5, 2)    NULL,
    RespiratoryRate SMALLINT         NULL,
    SpO2            TINYINT          NULL,
    HeightCm        DECIMAL(6, 2)    NULL,
    WeightKg        DECIMAL(6, 2)    NULL,
    BloodGlucoseMgDl DECIMAL(6, 2)   NULL,
    Observations    NVARCHAR(MAX)    NULL,
    RecordedBy      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdObs_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdObs_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_IpdObs_BpSys CHECK (BpSystolic IS NULL OR BpSystolic BETWEEN 40 AND 300),
    CONSTRAINT CK_IpdObs_BpDia CHECK (BpDiastolic IS NULL OR BpDiastolic BETWEEN 20 AND 200),
    CONSTRAINT CK_IpdObs_SpO2 CHECK (SpO2 IS NULL OR SpO2 BETWEEN 50 AND 100)
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdProgressNotes', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdProgressNotes (
    Id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdNotes PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNotes_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNotes_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    PatientId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNotes_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    NoteType             NVARCHAR(24)     NOT NULL,
    NoteText             NVARCHAR(MAX)    NOT NULL,
    ClinicalInstructions NVARCHAR(MAX)    NULL,
    Status               NVARCHAR(20)     NOT NULL CONSTRAINT DF_IpdNotes_Status DEFAULT N'COMPLETED',
    Version              INT              NOT NULL CONSTRAINT DF_IpdNotes_Version DEFAULT 1,
    AuthorId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNotes_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    RecordedAt           DATETIME2(3)     NOT NULL,
    CreatedAt            DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdNotes_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt            DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdNotes_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_IpdNotes_Type CHECK (NoteType IN (N'DOCTOR_PROGRESS', N'NURSING', N'OBSERVATION')),
    CONSTRAINT CK_IpdNotes_Status CHECK (Status IN (N'DRAFT', N'COMPLETED'))
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdProgressNoteRevisions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdProgressNoteRevisions (
    Id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdNoteRev PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNoteRev_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    NoteId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNoteRev_Notes FOREIGN KEY REFERENCES dbo.IpdProgressNotes(Id),
    PreviousNoteText NVARCHAR(MAX)    NOT NULL,
    PreviousVersion  INT              NOT NULL,
    Reason           NVARCHAR(500)    NOT NULL,
    EditedBy         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdNoteRev_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    EditedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdNoteRev_EditedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 4. IPD Medicine Orders, Schedules & MAR
 * ============================================================ */
IF OBJECT_ID(N'dbo.IpdMedicineOrders', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdMedicineOrders (
    Id                    UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdMedOrders PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId              UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMedOrd_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMedOrd_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    PatientId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMedOrd_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    MedicineId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMedOrd_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    MedicineNameSnapshot  NVARCHAR(160)    NOT NULL,
    StrengthSnapshot      NVARCHAR(80)     NULL,
    DosageFormSnapshot    NVARCHAR(40)     NOT NULL,
    Dose                  NVARCHAR(80)     NOT NULL,
    Route                 NVARCHAR(40)     NOT NULL,
    FrequencyType         NVARCHAR(24)     NOT NULL,
    IntervalHours         SMALLINT         NULL,
    ScheduledTimesJson    NVARCHAR(500)    NULL,
    StartAt               DATETIME2(3)     NOT NULL,
    EndAt                 DATETIME2(3)     NULL,
    DurationText          NVARCHAR(80)     NULL,
    MealTiming            NVARCHAR(40)     NULL,
    SpecialInstructions   NVARCHAR(500)    NULL,
    PrescribingDoctorId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMedOrd_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    Status                NVARCHAR(24)     NOT NULL CONSTRAINT DF_IpdMedOrd_Status DEFAULT N'ACTIVE',
    DiscontinuationReason NVARCHAR(500)    NULL,
    DiscontinuedAt        DATETIME2(3)     NULL,
    DiscontinuedBy        UNIQUEIDENTIFIER NULL CONSTRAINT FK_IpdMedOrd_DiscontBy FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt             DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdMedOrd_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt             DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdMedOrd_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_IpdMedOrd_Freq CHECK (
      FrequencyType IN (N'QD', N'BID', N'TID', N'QID', N'EVERY_N_HOURS', N'PRN', N'ONCE')
    ),
    CONSTRAINT CK_IpdMedOrd_Status CHECK (Status IN (N'DRAFT', N'ACTIVE', N'DISCONTINUED', N'COMPLETED'))
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdAdministrationSchedules', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdAdministrationSchedules (
    Id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdAdmSched PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdmSched_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    OrderId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdmSched_Orders FOREIGN KEY REFERENCES dbo.IpdMedicineOrders(Id),
    AdmissionId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdAdmSched_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    ScheduledAt    DATETIME2(3)     NOT NULL,
    Status         NVARCHAR(24)     NOT NULL CONSTRAINT DF_IpdAdmSched_Status DEFAULT N'SCHEDULED',
    CreatedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdAdmSched_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_IpdAdmSched_Order_Time UNIQUE (OrderId, ScheduledAt),
    CONSTRAINT CK_IpdAdmSched_Status CHECK (
      Status IN (N'SCHEDULED', N'ADMINISTERED', N'MISSED', N'HELD', N'REFUSED', N'CANCELLED')
    )
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdMedicationAdministrations', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdMedicationAdministrations (
    Id                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdMar PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMar_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    ScheduleId        UNIQUEIDENTIFIER NULL CONSTRAINT FK_IpdMar_Sched FOREIGN KEY REFERENCES dbo.IpdAdministrationSchedules(Id),
    OrderId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMar_Orders FOREIGN KEY REFERENCES dbo.IpdMedicineOrders(Id),
    AdmissionId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMar_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    PatientId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMar_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    ScheduledAt       DATETIME2(3)     NOT NULL,
    AdministeredAt    DATETIME2(3)     NULL,
    DoseAdministered  NVARCHAR(80)     NOT NULL,
    Route             NVARCHAR(40)     NOT NULL,
    Status            NVARCHAR(24)     NOT NULL,
    Reason            NVARCHAR(500)    NULL,
    Notes             NVARCHAR(500)    NULL,
    SupplySource      NVARCHAR(20)     NOT NULL CONSTRAINT DF_IpdMar_Supply DEFAULT N'EXTERNAL',
    StockBatchId      UNIQUEIDENTIFIER NULL CONSTRAINT FK_IpdMar_Batches FOREIGN KEY REFERENCES dbo.StockBatches(Id),
    StockMovementId   UNIQUEIDENTIFIER NULL CONSTRAINT FK_IpdMar_Movements FOREIGN KEY REFERENCES dbo.StockMovements(Id),
    AdministeredBy    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdMar_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdMar_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_IpdMar_Status CHECK (
      Status IN (N'SCHEDULED', N'ADMINISTERED', N'MISSED', N'HELD', N'REFUSED', N'CANCELLED')
    ),
    CONSTRAINT CK_IpdMar_Supply CHECK (SupplySource IN (N'IN_CLINIC', N'EXTERNAL'))
  );
END;
GO

/* Prevent duplicate administration of the same scheduled dose */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_IpdMar_AdministeredSchedule' AND object_id = OBJECT_ID(N'dbo.IpdMedicationAdministrations'))
  CREATE UNIQUE INDEX UX_IpdMar_AdministeredSchedule
    ON dbo.IpdMedicationAdministrations (ScheduleId)
    WHERE ScheduleId IS NOT NULL AND Status = N'ADMINISTERED';
GO

/* ============================================================
 * 5. Transfers & Discharge Summaries
 * ============================================================ */
IF OBJECT_ID(N'dbo.IpdTransfers', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdTransfers (
    Id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdTransfers PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    FromWardId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_FromWard FOREIGN KEY REFERENCES dbo.IpdWards(Id),
    FromBedId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_FromBed FOREIGN KEY REFERENCES dbo.IpdBeds(Id),
    ToWardId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_ToWard FOREIGN KEY REFERENCES dbo.IpdWards(Id),
    ToBedId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_ToBed FOREIGN KEY REFERENCES dbo.IpdBeds(Id),
    TransferredAt  DATETIME2(3)     NOT NULL,
    Reason         NVARCHAR(500)    NOT NULL,
    TransferredBy  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdTrf_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdTrf_CreatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdDischargeSummaries', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdDischargeSummaries (
    Id                  UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdDischarge PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdDis_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT UQ_IpdDis_Admission UNIQUE
                                         CONSTRAINT FK_IpdDis_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    PatientId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdDis_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    DischargedAt        DATETIME2(3)     NOT NULL,
    DischargeStatus     NVARCHAR(24)     NOT NULL,
    FinalDiagnosis      NVARCHAR(1000)   NOT NULL,
    SummaryText         NVARCHAR(MAX)    NOT NULL,
    TreatmentProvided   NVARCHAR(MAX)    NULL,
    ProceduresText      NVARCHAR(MAX)    NULL,
    DischargeMedicines  NVARCHAR(MAX)    NULL,
    FollowUpInstructions NVARCHAR(1000)  NULL,
    LanguageCode        NVARCHAR(8)      NOT NULL CONSTRAINT DF_IpdDis_Lang DEFAULT N'en',
    DischargingDoctorId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdDis_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    OutstandingBalance  DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_IpdDis_Balance DEFAULT 0,
    Version             INT              NOT NULL CONSTRAINT DF_IpdDis_Version DEFAULT 1,
    AmendmentReason     NVARCHAR(500)    NULL,
    CreatedAt           DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdDis_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt           DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdDis_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_IpdDis_Status CHECK (
      DischargeStatus IN (N'RECOVERED', N'IMPROVED', N'REFERRED', N'LAMA', N'EXPIRED')
    ),
    CONSTRAINT CK_IpdDis_Lang CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn'))
  );
END;
GO

/* ============================================================
 * 6. IPD Charge Categories & Charges (Linked to Phase 2 Invoices)
 * ============================================================ */
IF OBJECT_ID(N'dbo.IpdChargeCategories', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdChargeCategories (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdChargeCat PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdChargeCat_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    Code        NVARCHAR(32)     NOT NULL,
    DisplayName NVARCHAR(120)    NOT NULL,
    DefaultRate DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_IpdChargeCat_Rate DEFAULT 0,
    IsActive    BIT              NOT NULL CONSTRAINT DF_IpdChargeCat_IsActive DEFAULT 1,
    CONSTRAINT UQ_IpdChargeCat_Clinic_Code UNIQUE (ClinicId, Code),
    CONSTRAINT CK_IpdChargeCat_Rate CHECK (DefaultRate >= 0)
  );
END;
GO

IF OBJECT_ID(N'dbo.IpdCharges', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.IpdCharges (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_IpdCharges PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdChg_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    AdmissionId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdChg_Adm FOREIGN KEY REFERENCES dbo.IpdAdmissions(Id),
    PatientId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdChg_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    CategoryCode    NVARCHAR(32)     NOT NULL,
    ChargeDate      DATE             NOT NULL,
    Description     NVARCHAR(255)    NOT NULL,
    Quantity        DECIMAL(10, 2)   NOT NULL,
    UnitPrice       DECIMAL(18, 2)   NOT NULL,
    DiscountAmount  DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_IpdChg_Discount DEFAULT 0,
    LineTotal       DECIMAL(18, 2)   NOT NULL,
    IdempotencyKey  NVARCHAR(120)    NULL,
    InvoiceId       UNIQUEIDENTIFIER NULL CONSTRAINT FK_IpdChg_Invoices FOREIGN KEY REFERENCES dbo.Invoices(Id),
    CreatedBy       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_IpdChg_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt       DATETIME2(3)     NOT NULL CONSTRAINT DF_IpdChg_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_IpdChg_Qty CHECK (Quantity > 0),
    CONSTRAINT CK_IpdChg_Price CHECK (UnitPrice >= 0),
    CONSTRAINT CK_IpdChg_Discount CHECK (DiscountAmount >= 0),
    CONSTRAINT CK_IpdChg_Total CHECK (LineTotal >= 0)
  );
END;
GO

/* Prevent duplicate daily bed charges per admission + date */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_IpdCharges_IdempotencyKey' AND object_id = OBJECT_ID(N'dbo.IpdCharges'))
  CREATE UNIQUE INDEX UX_IpdCharges_IdempotencyKey
    ON dbo.IpdCharges (ClinicId, IdempotencyKey)
    WHERE IdempotencyKey IS NOT NULL;
GO

/* ============================================================
 * 7. Performance Indexes
 * ============================================================ */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IpdAdmissions_Clinic_Status' AND object_id = OBJECT_ID(N'dbo.IpdAdmissions'))
  CREATE INDEX IX_IpdAdmissions_Clinic_Status ON dbo.IpdAdmissions (ClinicId, Status, AdmittedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IpdObs_Admission_Time' AND object_id = OBJECT_ID(N'dbo.IpdObservations'))
  CREATE INDEX IX_IpdObs_Admission_Time ON dbo.IpdObservations (AdmissionId, ObservedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IpdNotes_Admission_Time' AND object_id = OBJECT_ID(N'dbo.IpdProgressNotes'))
  CREATE INDEX IX_IpdNotes_Admission_Time ON dbo.IpdProgressNotes (AdmissionId, RecordedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IpdMedOrders_Admission_Status' AND object_id = OBJECT_ID(N'dbo.IpdMedicineOrders'))
  CREATE INDEX IX_IpdMedOrders_Admission_Status ON dbo.IpdMedicineOrders (AdmissionId, Status);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IpdMar_Admission_Time' AND object_id = OBJECT_ID(N'dbo.IpdMedicationAdministrations'))
  CREATE INDEX IX_IpdMar_Admission_Time ON dbo.IpdMedicationAdministrations (AdmissionId, ScheduledAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_IpdCharges_Admission_Date' AND object_id = OBJECT_ID(N'dbo.IpdCharges'))
  CREATE INDEX IX_IpdCharges_Admission_Date ON dbo.IpdCharges (AdmissionId, ChargeDate DESC);
GO
