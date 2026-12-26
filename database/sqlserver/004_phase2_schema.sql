/*
 * Phase 2 SQL Server Express Schema Migration
 * Target: Microsoft SQL Server 2019+ / Express
 * Depends on: 001_phase1_schema.sql
 *
 * Conventions:
 * - All timestamps are UTC DATETIME2(3).
 * - All monetary amounts use DECIMAL(18, 2) (no floating-point types).
 * - Soft-deactivation (IsActive BIT) preserves historical references.
 * - Clinical snapshots preserve medicine details at prescription time.
 */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
 * 1. Companies (Medicine Manufacturers)
 * ============================================================ */
IF OBJECT_ID(N'dbo.Companies', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Companies (
    Id            UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Companies PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Companies_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    CompanyName   NVARCHAR(160)    NOT NULL,
    Description   NVARCHAR(500)    NULL,
    ContactNumber NVARCHAR(30)     NULL,
    Address       NVARCHAR(500)    NULL,
    IsActive      BIT              NOT NULL CONSTRAINT DF_Companies_IsActive DEFAULT 1,
    CreatedBy     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Companies_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_Companies_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_Companies_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Companies_Clinic_Name UNIQUE (ClinicId, CompanyName)
  );
END;
GO

/* ============================================================
 * 2. Medicines Master
 * ============================================================ */
IF OBJECT_ID(N'dbo.Medicines', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Medicines (
    Id                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Medicines PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Medicines_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    CompanyId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Medicines_Companies FOREIGN KEY REFERENCES dbo.Companies(Id),
    MedicineName      NVARCHAR(160)    NOT NULL,
    GenericName       NVARCHAR(160)    NULL,
    Strength          NVARCHAR(80)     NULL,
    DosageForm        NVARCHAR(40)     NOT NULL,
    Description       NVARCHAR(500)    NULL,
    LowStockThreshold INT              NOT NULL CONSTRAINT DF_Medicines_LowStockThreshold DEFAULT 10,
    IsActive          BIT              NOT NULL CONSTRAINT DF_Medicines_IsActive DEFAULT 1,
    CreatedBy         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Medicines_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_Medicines_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_Medicines_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Medicines_Unique UNIQUE (ClinicId, CompanyId, MedicineName, DosageForm, Strength),
    CONSTRAINT CK_Medicines_DosageForm CHECK (
      DosageForm IN (N'TABLET', N'CAPSULE', N'SYRUP', N'INJECTION', N'DROPS', N'CREAM', N'OINTMENT', N'POWDER', N'OTHER')
    ),
    CONSTRAINT CK_Medicines_LowStockThreshold CHECK (LowStockThreshold >= 0)
  );
END;
GO

/* ============================================================
 * 3. Diseases & Symptoms Master
 * ============================================================ */
IF OBJECT_ID(N'dbo.Diseases', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Diseases (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Diseases PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Diseases_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    DiseaseName NVARCHAR(160)    NOT NULL,
    Code        NVARCHAR(40)     NULL,
    Description NVARCHAR(500)    NULL,
    IsActive    BIT              NOT NULL CONSTRAINT DF_Diseases_IsActive DEFAULT 1,
    CreatedBy   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Diseases_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Diseases_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Diseases_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Diseases_Clinic_Name UNIQUE (ClinicId, DiseaseName)
  );
END;
GO

IF OBJECT_ID(N'dbo.Symptoms', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Symptoms (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Symptoms PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Symptoms_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    SymptomName NVARCHAR(160)    NOT NULL,
    Description NVARCHAR(500)    NULL,
    IsActive    BIT              NOT NULL CONSTRAINT DF_Symptoms_IsActive DEFAULT 1,
    CreatedBy   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Symptoms_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Symptoms_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Symptoms_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Symptoms_Clinic_Name UNIQUE (ClinicId, SymptomName)
  );
END;
GO

/* ============================================================
 * 4. TokenCounters & OPD Visits
 * ============================================================ */
IF OBJECT_ID(N'dbo.TokenCounters', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.TokenCounters (
    ClinicId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TokenCounters_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    DoctorId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TokenCounters_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    BusinessDate DATE             NOT NULL,
    LastToken    INT              NOT NULL CONSTRAINT DF_TokenCounters_LastToken DEFAULT 0,
    UpdatedAt    DATETIME2(3)     NOT NULL CONSTRAINT DF_TokenCounters_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_TokenCounters PRIMARY KEY (ClinicId, DoctorId, BusinessDate)
  );
END;
GO

IF OBJECT_ID(N'dbo.Visits', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Visits (
    Id                 UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Visits PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Visits_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PatientId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Visits_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    DoctorId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Visits_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    BusinessDate       DATE             NOT NULL,
    TokenNumber        INT              NOT NULL,
    VisitType          NVARCHAR(24)     NOT NULL,
    VisitStatus        NVARCHAR(24)     NOT NULL CONSTRAINT DF_Visits_Status DEFAULT N'WAITING',
    ChiefComplaint     NVARCHAR(500)    NULL,
    CancellationReason NVARCHAR(500)    NULL,
    CreatedBy          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Visits_CreatedBy FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt          DATETIME2(3)     NOT NULL CONSTRAINT DF_Visits_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt          DATETIME2(3)     NOT NULL CONSTRAINT DF_Visits_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Visits_Clinic_Doctor_Date_Token UNIQUE (ClinicId, DoctorId, BusinessDate, TokenNumber),
    CONSTRAINT CK_Visits_Type CHECK (VisitType IN (N'NEW_CONSULTATION', N'FOLLOW_UP')),
    CONSTRAINT CK_Visits_Status CHECK (VisitStatus IN (N'WAITING', N'IN_CONSULTATION', N'COMPLETED', N'CANCELLED')),
    CONSTRAINT CK_Visits_Token CHECK (TokenNumber > 0)
  );
END;
GO

/* ============================================================
 * 5. Consultations, Revisions, Vitals, Symptoms & Diagnoses
 * ============================================================ */
IF OBJECT_ID(N'dbo.Consultations', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Consultations (
    Id                      UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Consultations PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId                UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Consultations_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    VisitId                 UNIQUEIDENTIFIER NOT NULL CONSTRAINT UQ_Consultations_VisitId UNIQUE
                                             CONSTRAINT FK_Consultations_Visits FOREIGN KEY REFERENCES dbo.Visits(Id),
    PatientId               UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Consultations_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    DoctorId                UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Consultations_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    ConsultationDate        DATETIME2(3)     NOT NULL CONSTRAINT DF_Consultations_Date DEFAULT SYSUTCDATETIME(),
    ChiefComplaints         NVARCHAR(MAX)    NULL,
    HistoryOfPresentIllness NVARCHAR(MAX)    NULL,
    MedicalHistoryNotes     NVARCHAR(MAX)    NULL,
    ExaminationFindings     NVARCHAR(MAX)    NULL,
    ClinicalAssessment      NVARCHAR(MAX)    NULL,
    Diagnosis               NVARCHAR(1000)   NULL,
    TreatmentPlan           NVARCHAR(MAX)    NULL,
    FollowUpDate            DATE             NULL,
    Status                  NVARCHAR(24)     NOT NULL CONSTRAINT DF_Consultations_Status DEFAULT N'DRAFT',
    CompletedAt             DATETIME2(3)     NULL,
    CreatedAt               DATETIME2(3)     NOT NULL CONSTRAINT DF_Consultations_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt               DATETIME2(3)     NOT NULL CONSTRAINT DF_Consultations_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Consultations_Status CHECK (Status IN (N'DRAFT', N'COMPLETED'))
  );
END;
GO

IF OBJECT_ID(N'dbo.ConsultationRevisions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ConsultationRevisions (
    Id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_ConsultationRevisions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ConsultationId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationRevisions_Consultations FOREIGN KEY REFERENCES dbo.Consultations(Id),
    ClinicId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationRevisions_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    EditedBy         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationRevisions_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    PreviousSnapshot NVARCHAR(MAX)    NOT NULL,
    Reason           NVARCHAR(500)    NOT NULL,
    EditedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_ConsultationRevisions_EditedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

IF OBJECT_ID(N'dbo.ConsultationVitals', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ConsultationVitals (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_ConsultationVitals PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationVitals_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PatientId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationVitals_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    VisitId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationVitals_Visits FOREIGN KEY REFERENCES dbo.Visits(Id),
    ConsultationId  UNIQUEIDENTIFIER NULL CONSTRAINT FK_ConsultationVitals_Consultations FOREIGN KEY REFERENCES dbo.Consultations(Id),
    BpSystolic      SMALLINT         NULL,
    BpDiastolic     SMALLINT         NULL,
    PulseRate       SMALLINT         NULL,
    TemperatureC    DECIMAL(5, 2)    NULL,
    WeightKg        DECIMAL(6, 2)    NULL,
    HeightCm        DECIMAL(6, 2)    NULL,
    SpO2            TINYINT          NULL,
    RespiratoryRate SMALLINT         NULL,
    Notes           NVARCHAR(500)    NULL,
    MeasuredAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_ConsultationVitals_MeasuredAt DEFAULT SYSUTCDATETIME(),
    RecordedBy      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationVitals_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CONSTRAINT CK_Vitals_BpSystolic CHECK (BpSystolic IS NULL OR (BpSystolic BETWEEN 40 AND 300)),
    CONSTRAINT CK_Vitals_BpDiastolic CHECK (BpDiastolic IS NULL OR (BpDiastolic BETWEEN 20 AND 200)),
    CONSTRAINT CK_Vitals_Pulse CHECK (PulseRate IS NULL OR (PulseRate BETWEEN 20 AND 250)),
    CONSTRAINT CK_Vitals_SpO2 CHECK (SpO2 IS NULL OR (SpO2 BETWEEN 50 AND 100))
  );
END;
GO

IF OBJECT_ID(N'dbo.ConsultationSymptoms', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ConsultationSymptoms (
    ConsultationId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationSymptoms_Consultations FOREIGN KEY REFERENCES dbo.Consultations(Id),
    SymptomId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationSymptoms_Symptoms FOREIGN KEY REFERENCES dbo.Symptoms(Id),
    ClinicId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationSymptoms_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    CONSTRAINT PK_ConsultationSymptoms PRIMARY KEY (ConsultationId, SymptomId)
  );
END;
GO

IF OBJECT_ID(N'dbo.ConsultationDiagnoses', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ConsultationDiagnoses (
    ConsultationId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationDiagnoses_Consultations FOREIGN KEY REFERENCES dbo.Consultations(Id),
    DiseaseId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationDiagnoses_Diseases FOREIGN KEY REFERENCES dbo.Diseases(Id),
    ClinicId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ConsultationDiagnoses_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    CONSTRAINT PK_ConsultationDiagnoses PRIMARY KEY (ConsultationId, DiseaseId)
  );
END;
GO

/* ============================================================
 * 6. Prescriptions & Items (with immutable medicine snapshots)
 * ============================================================ */
IF OBJECT_ID(N'dbo.Prescriptions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Prescriptions (
    Id                  UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Prescriptions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Prescriptions_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PatientId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Prescriptions_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    VisitId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Prescriptions_Visits FOREIGN KEY REFERENCES dbo.Visits(Id),
    ConsultationId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Prescriptions_Consultations FOREIGN KEY REFERENCES dbo.Consultations(Id),
    DoctorId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Prescriptions_Doctors FOREIGN KEY REFERENCES dbo.Users(Id),
    PrescriptionDate    DATETIME2(3)     NOT NULL CONSTRAINT DF_Prescriptions_Date DEFAULT SYSUTCDATETIME(),
    DiagnosisReference  NVARCHAR(1000)   NULL,
    GeneralInstructions NVARCHAR(2000)   NULL,
    FollowUpDate        DATE             NULL,
    FulfillmentType     NVARCHAR(24)     NOT NULL CONSTRAINT DF_Prescriptions_Fulfillment DEFAULT N'EXTERNAL',
    LanguageCode        NVARCHAR(10)     NOT NULL CONSTRAINT DF_Prescriptions_Language DEFAULT N'en',
    Status              NVARCHAR(24)     NOT NULL CONSTRAINT DF_Prescriptions_Status DEFAULT N'DRAFT',
    FinalizedAt         DATETIME2(3)     NULL,
    CreatedAt           DATETIME2(3)     NOT NULL CONSTRAINT DF_Prescriptions_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt           DATETIME2(3)     NOT NULL CONSTRAINT DF_Prescriptions_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Prescriptions_Status CHECK (Status IN (N'DRAFT', N'FINALIZED', N'CANCELLED')),
    CONSTRAINT CK_Prescriptions_Fulfillment CHECK (FulfillmentType IN (N'IN_CLINIC', N'EXTERNAL', N'MIXED')),
    CONSTRAINT CK_Prescriptions_Language CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn'))
  );
END;
GO

IF OBJECT_ID(N'dbo.PrescriptionItems', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PrescriptionItems (
    Id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PrescriptionItems PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    PrescriptionId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PrescriptionItems_Prescriptions FOREIGN KEY REFERENCES dbo.Prescriptions(Id),
    MedicineId           UNIQUEIDENTIFIER NULL CONSTRAINT FK_PrescriptionItems_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    MedicineNameSnapshot NVARCHAR(160)    NOT NULL,
    StrengthSnapshot     NVARCHAR(80)     NULL,
    DosageFormSnapshot   NVARCHAR(40)     NOT NULL,
    Dose                 NVARCHAR(80)     NOT NULL,
    Route                NVARCHAR(60)     NULL,
    Frequency            NVARCHAR(80)     NOT NULL,
    Duration             NVARCHAR(80)     NOT NULL,
    Quantity             DECIMAL(10, 2)   NOT NULL,
    MealTiming           NVARCHAR(32)     NOT NULL CONSTRAINT DF_PrescriptionItems_MealTiming DEFAULT N'NOT_SPECIFIED',
    TimeOfDay            NVARCHAR(120)    NULL,
    SpecialInstructions  NVARCHAR(500)    NULL,
    SortOrder            INT              NOT NULL CONSTRAINT DF_PrescriptionItems_SortOrder DEFAULT 0,
    CONSTRAINT CK_PrescriptionItems_Quantity CHECK (Quantity > 0),
    CONSTRAINT CK_PrescriptionItems_MealTiming CHECK (
      MealTiming IN (N'BEFORE_FOOD', N'AFTER_FOOD', N'WITH_FOOD', N'EMPTY_STOMACH', N'NOT_SPECIFIED')
    )
  );
END;
GO

/* ============================================================
 * 7. Inventory: StockBatches & StockMovements
 * ============================================================ */
IF OBJECT_ID(N'dbo.StockBatches', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.StockBatches (
    Id                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_StockBatches PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockBatches_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    MedicineId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockBatches_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    BatchNumber       NVARCHAR(80)     NOT NULL,
    ManufacturingDate DATE             NULL,
    ExpiryDate        DATE             NOT NULL,
    PurchasePrice     DECIMAL(18, 2)   NOT NULL,
    SellingPrice      DECIMAL(18, 2)   NOT NULL,
    InitialQuantity   DECIMAL(12, 2)   NOT NULL,
    AvailableQuantity DECIMAL(12, 2)   NOT NULL,
    Supplier          NVARCHAR(160)    NULL,
    ReceivedDate      DATE             NOT NULL,
    CreatedBy         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockBatches_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_StockBatches_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_StockBatches_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_StockBatches_Clinic_Medicine_Batch UNIQUE (ClinicId, MedicineId, BatchNumber),
    CONSTRAINT CK_StockBatches_Prices CHECK (PurchasePrice >= 0 AND SellingPrice >= 0),
    CONSTRAINT CK_StockBatches_Quantities CHECK (InitialQuantity > 0 AND AvailableQuantity >= 0)
  );
END;
GO

IF OBJECT_ID(N'dbo.StockMovements', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.StockMovements (
    Id            UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_StockMovements PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockMovements_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    MedicineId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockMovements_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    BatchId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockMovements_Batches FOREIGN KEY REFERENCES dbo.StockBatches(Id),
    MovementType  NVARCHAR(32)     NOT NULL,
    QuantityDelta DECIMAL(12, 2)   NOT NULL,
    ReferenceType NVARCHAR(40)     NULL,
    ReferenceId   NVARCHAR(100)    NULL,
    Reason        NVARCHAR(500)    NOT NULL,
    CreatedBy     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_StockMovements_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_StockMovements_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_StockMovements_Type CHECK (
      MovementType IN (N'OPENING_STOCK', N'RECEIVED', N'DISPENSE', N'ADJUSTMENT_IN', N'ADJUSTMENT_OUT', N'EXPIRY_WRITEOFF')
    )
  );
END;
GO

/* ============================================================
 * 8. Dispensings & DispensingItems
 * ============================================================ */
IF OBJECT_ID(N'dbo.Dispensings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Dispensings (
    Id              UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Dispensings PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Dispensings_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PatientId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Dispensings_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    VisitId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Dispensings_Visits FOREIGN KEY REFERENCES dbo.Visits(Id),
    PrescriptionId  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Dispensings_Prescriptions FOREIGN KEY REFERENCES dbo.Prescriptions(Id),
    FulfillmentType NVARCHAR(24)     NOT NULL,
    DispensedBy     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Dispensings_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    DispensedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_Dispensings_DispensedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Dispensings_Fulfillment CHECK (FulfillmentType IN (N'IN_CLINIC', N'EXTERNAL'))
  );
END;
GO

IF OBJECT_ID(N'dbo.DispensingItems', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.DispensingItems (
    Id                 UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_DispensingItems PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    DispensingId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_DispensingItems_Dispensings FOREIGN KEY REFERENCES dbo.Dispensings(Id),
    PrescriptionItemId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_DispensingItems_PrescriptionItems FOREIGN KEY REFERENCES dbo.PrescriptionItems(Id),
    MedicineId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_DispensingItems_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    BatchId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_DispensingItems_Batches FOREIGN KEY REFERENCES dbo.StockBatches(Id),
    QuantityDispensed  DECIMAL(12, 2)   NOT NULL,
    UnitSellingPrice   DECIMAL(18, 2)   NOT NULL,
    CONSTRAINT CK_DispensingItems_Quantity CHECK (QuantityDispensed > 0),
    CONSTRAINT CK_DispensingItems_Price CHECK (UnitSellingPrice >= 0)
  );
END;
GO

/* ============================================================
 * 9. Billing: InvoiceNumberCounters, Invoices, InvoiceLines, Payments, PaymentAdjustments
 * ============================================================ */
IF OBJECT_ID(N'dbo.InvoiceNumberCounters', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.InvoiceNumberCounters (
    ClinicId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_InvoiceNumberCounters PRIMARY KEY
                                CONSTRAINT FK_InvoiceNumberCounters_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    LastNumber INT              NOT NULL CONSTRAINT DF_InvoiceNumberCounters_LastNumber DEFAULT 0,
    UpdatedAt  DATETIME2(3)     NOT NULL CONSTRAINT DF_InvoiceNumberCounters_UpdatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

IF OBJECT_ID(N'dbo.Invoices', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Invoices (
    Id                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Invoices PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Invoices_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PatientId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Invoices_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    VisitId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Invoices_Visits FOREIGN KEY REFERENCES dbo.Visits(Id),
    InvoiceNumber     NVARCHAR(40)     NOT NULL,
    ConsultationFee   DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_Invoices_ConsultationFee DEFAULT 0,
    MedicineAmount    DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_Invoices_MedicineAmount DEFAULT 0,
    DiscountAmount    DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_Invoices_Discount DEFAULT 0,
    TaxAmount         DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_Invoices_Tax DEFAULT 0,
    TotalAmount       DECIMAL(18, 2)   NOT NULL,
    PaidAmount        DECIMAL(18, 2)   NOT NULL CONSTRAINT DF_Invoices_Paid DEFAULT 0,
    OutstandingAmount DECIMAL(18, 2)   NOT NULL,
    Status            NVARCHAR(24)     NOT NULL CONSTRAINT DF_Invoices_Status DEFAULT N'UNPAID',
    CreatedBy         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Invoices_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_Invoices_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt         DATETIME2(3)     NOT NULL CONSTRAINT DF_Invoices_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Invoices_Clinic_Number UNIQUE (ClinicId, InvoiceNumber),
    CONSTRAINT CK_Invoices_Amounts CHECK (
      ConsultationFee >= 0 AND MedicineAmount >= 0 AND DiscountAmount >= 0 AND TaxAmount >= 0
      AND TotalAmount >= 0 AND PaidAmount >= 0 AND OutstandingAmount >= 0
    ),
    CONSTRAINT CK_Invoices_Status CHECK (Status IN (N'UNPAID', N'PARTIALLY_PAID', N'PAID', N'VOID'))
  );
END;
GO

IF OBJECT_ID(N'dbo.InvoiceLines', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.InvoiceLines (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_InvoiceLines PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    InvoiceId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_InvoiceLines_Invoices FOREIGN KEY REFERENCES dbo.Invoices(Id),
    MedicineId  UNIQUEIDENTIFIER NULL CONSTRAINT FK_InvoiceLines_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    Description NVARCHAR(255)    NOT NULL,
    Quantity    DECIMAL(12, 2)   NOT NULL,
    UnitPrice   DECIMAL(18, 2)   NOT NULL,
    LineTotal   DECIMAL(18, 2)   NOT NULL,
    CONSTRAINT CK_InvoiceLines_Positive CHECK (Quantity > 0 AND UnitPrice >= 0 AND LineTotal >= 0)
  );
END;
GO

IF OBJECT_ID(N'dbo.Payments', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Payments (
    Id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Payments PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Payments_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    InvoiceId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Payments_Invoices FOREIGN KEY REFERENCES dbo.Invoices(Id),
    PatientId            UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Payments_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    Amount               DECIMAL(18, 2)   NOT NULL,
    PaymentMethod        NVARCHAR(24)     NOT NULL,
    TransactionReference NVARCHAR(120)    NULL,
    PaymentDate          DATETIME2(3)     NOT NULL CONSTRAINT DF_Payments_Date DEFAULT SYSUTCDATETIME(),
    RecordedBy           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Payments_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CONSTRAINT CK_Payments_Amount CHECK (Amount > 0),
    CONSTRAINT CK_Payments_Method CHECK (PaymentMethod IN (N'CASH', N'UPI', N'OTHER'))
  );
END;
GO

IF OBJECT_ID(N'dbo.PaymentAdjustments', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PaymentAdjustments (
    Id         UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PaymentAdjustments PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PaymentAdjustments_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PaymentId  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PaymentAdjustments_Payments FOREIGN KEY REFERENCES dbo.Payments(Id),
    InvoiceId  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PaymentAdjustments_Invoices FOREIGN KEY REFERENCES dbo.Invoices(Id),
    Amount     DECIMAL(18, 2)   NOT NULL,
    Reason     NVARCHAR(500)    NOT NULL,
    RecordedBy UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PaymentAdjustments_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt  DATETIME2(3)     NOT NULL CONSTRAINT DF_PaymentAdjustments_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_PaymentAdjustments_NonZero CHECK (Amount <> 0)
  );
END;
GO
