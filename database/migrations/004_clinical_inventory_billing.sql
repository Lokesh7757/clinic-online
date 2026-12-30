/*
  Migration 004 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Masters, Prescriptions, Medicine Inventory, Dispensing, and Billing
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration relative to Migrations 001 and 002:
  - Monetary amounts use BIGINT/INT integer paise (INR * 100). Never FLOAT/DECIMAL for totals.
  - All clinical and financial records preserve immutable historical snapshots.
  - All entities reference existing dbo.Patients(PatientId), dbo.Visits(VisitId),
    and dbo.Consultations(ConsultationId). No duplicate patient tables.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 004 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 004 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '004')
    BEGIN
        PRINT 'Migration 004 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Masters: Units, Diseases, Symptoms, Medicines
    IF OBJECT_ID('dbo.Units', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Units
        (
            UnitId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Units PRIMARY KEY,
            Name NVARCHAR(40) NOT NULL,
            Symbol NVARCHAR(20) NOT NULL,
            Active BIT NOT NULL CONSTRAINT DF_Units_Active DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Units_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Units_Name UNIQUE (Name)
        );
    END;

    IF OBJECT_ID('dbo.Diseases', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Diseases
        (
            DiseaseId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Diseases PRIMARY KEY,
            Name NVARCHAR(160) NOT NULL,
            IcdCode NVARCHAR(20) NULL,
            Active BIT NOT NULL CONSTRAINT DF_Diseases_Active DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Diseases_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Diseases_Name UNIQUE (Name)
        );
    END;

    IF OBJECT_ID('dbo.Symptoms', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Symptoms
        (
            SymptomId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Symptoms PRIMARY KEY,
            Name NVARCHAR(160) NOT NULL,
            Active BIT NOT NULL CONSTRAINT DF_Symptoms_Active DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Symptoms_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Symptoms_Name UNIQUE (Name)
        );
    END;

    IF OBJECT_ID('dbo.Medicines', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Medicines
        (
            MedicineId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Medicines PRIMARY KEY,
            Name NVARCHAR(180) NOT NULL,
            GenericName NVARCHAR(180) NULL,
            Form NVARCHAR(60) NULL,
            Strength NVARCHAR(60) NULL,
            UnitId BIGINT NULL,
            ReorderLevel INT NOT NULL CONSTRAINT DF_Medicines_ReorderLevel DEFAULT 10,
            DefaultUnitPricePaise BIGINT NOT NULL CONSTRAINT DF_Medicines_Price DEFAULT 0,
            Active BIT NOT NULL CONSTRAINT DF_Medicines_Active DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Medicines_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Medicines_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_Medicines_Units FOREIGN KEY (UnitId) REFERENCES dbo.Units(UnitId),
            CONSTRAINT CK_Medicines_Reorder CHECK (ReorderLevel >= 0),
            CONSTRAINT CK_Medicines_Price CHECK (DefaultUnitPricePaise >= 0)
        );
    END;

    -- 2. Prescriptions & PrescriptionItems (immutable snapshots)
    IF OBJECT_ID('dbo.Prescriptions', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Prescriptions
        (
            PrescriptionId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Prescriptions PRIMARY KEY,
            ConsultationId BIGINT NOT NULL,
            PatientId BIGINT NOT NULL,
            Notes NVARCHAR(4000) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Prescriptions_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Prescriptions_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_Prescriptions_Consultations FOREIGN KEY (ConsultationId) REFERENCES dbo.Consultations(ConsultationId),
            CONSTRAINT FK_Prescriptions_Patients FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId)
        );
        CREATE INDEX IX_Prescriptions_Patient_CreatedAt ON dbo.Prescriptions(PatientId, CreatedAt DESC);
    END;

    IF OBJECT_ID('dbo.PrescriptionItems', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.PrescriptionItems
        (
            PrescriptionItemId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PrescriptionItems PRIMARY KEY,
            PrescriptionId BIGINT NOT NULL,
            MedicineId BIGINT NULL,
            MedicineNameSnapshot NVARCHAR(200) NOT NULL,
            Dosage NVARCHAR(100) NULL,
            Frequency NVARCHAR(100) NULL,
            Duration NVARCHAR(100) NULL,
            Quantity INT NOT NULL,
            Instructions NVARCHAR(500) NULL,
            IsExternal BIT NOT NULL CONSTRAINT DF_PrescriptionItems_External DEFAULT 0,
            CONSTRAINT FK_PrescriptionItems_Prescriptions FOREIGN KEY (PrescriptionId) REFERENCES dbo.Prescriptions(PrescriptionId),
            CONSTRAINT FK_PrescriptionItems_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT CK_PrescriptionItems_Qty CHECK (Quantity > 0)
        );
    END;

    -- 3. Inventory: StockBatches, Dispensing, StockMovements
    IF OBJECT_ID('dbo.StockBatches', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.StockBatches
        (
            BatchId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StockBatches PRIMARY KEY,
            MedicineId BIGINT NOT NULL,
            BatchNumber NVARCHAR(80) NOT NULL,
            ExpiryDate DATE NOT NULL,
            QuantityAvailable INT NOT NULL,
            UnitCostPaise BIGINT NOT NULL CONSTRAINT DF_StockBatches_Cost DEFAULT 0,
            UnitPricePaise BIGINT NOT NULL CONSTRAINT DF_StockBatches_Price DEFAULT 0,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_StockBatches_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_StockBatches_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT UQ_StockBatches_Med_Batch UNIQUE (MedicineId, BatchNumber),
            CONSTRAINT CK_StockBatches_QtyNonNeg CHECK (QuantityAvailable >= 0),
            CONSTRAINT CK_StockBatches_Prices CHECK (UnitCostPaise >= 0 AND UnitPricePaise >= 0)
        );
        CREATE INDEX IX_StockBatches_Expiry ON dbo.StockBatches(ExpiryDate ASC);
    END;

    IF OBJECT_ID('dbo.Dispensing', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Dispensing
        (
            DispensingId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Dispensing PRIMARY KEY,
            PrescriptionItemId BIGINT NOT NULL,
            BatchId BIGINT NOT NULL,
            PatientId BIGINT NOT NULL,
            QuantityDispensed INT NOT NULL,
            DispensedByUserId BIGINT NULL,
            DispensedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Dispensing_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_Dispensing_PrescriptionItems FOREIGN KEY (PrescriptionItemId) REFERENCES dbo.PrescriptionItems(PrescriptionItemId),
            CONSTRAINT FK_Dispensing_Batches FOREIGN KEY (BatchId) REFERENCES dbo.StockBatches(BatchId),
            CONSTRAINT FK_Dispensing_Patients FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId),
            CONSTRAINT FK_Dispensing_Users FOREIGN KEY (DispensedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_Dispensing_Qty CHECK (QuantityDispensed > 0)
        );
    END;

    IF OBJECT_ID('dbo.StockMovements', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.StockMovements
        (
            MovementId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StockMovements PRIMARY KEY,
            BatchId BIGINT NOT NULL,
            MovementType NVARCHAR(30) NOT NULL,
            QuantityDelta INT NOT NULL,
            ReferenceType NVARCHAR(40) NULL,
            ReferenceId BIGINT NULL,
            CreatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_StockMovements_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_StockMovements_Batches FOREIGN KEY (BatchId) REFERENCES dbo.StockBatches(BatchId),
            CONSTRAINT FK_StockMovements_Users FOREIGN KEY (CreatedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_StockMovements_Type CHECK (MovementType IN ('OPENING', 'PURCHASE', 'DISPENSE', 'ADJUSTMENT', 'RETURN', 'EXPIRY'))
        );
    END;

    -- 4. Billing: Invoices, InvoiceItems, Payments (integer paise only)
    IF OBJECT_ID('dbo.InvoiceNumberSeq', 'SO') IS NULL
    BEGIN
        CREATE SEQUENCE dbo.InvoiceNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;
    END;

    IF OBJECT_ID('dbo.Invoices', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Invoices
        (
            InvoiceId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Invoices PRIMARY KEY,
            InvoiceNumber NVARCHAR(32) NOT NULL,
            PatientId BIGINT NOT NULL,
            VisitId BIGINT NOT NULL,
            TotalPaise BIGINT NOT NULL,
            PaidPaise BIGINT NOT NULL CONSTRAINT DF_Invoices_Paid DEFAULT 0,
            VoidedAt DATETIME2(3) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Invoices_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Invoices_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Invoices_Number UNIQUE (InvoiceNumber),
            CONSTRAINT FK_Invoices_Patients FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId),
            CONSTRAINT FK_Invoices_Visits FOREIGN KEY (VisitId) REFERENCES dbo.Visits(VisitId),
            CONSTRAINT CK_Invoices_Amounts CHECK (TotalPaise >= 0 AND PaidPaise >= 0 AND PaidPaise <= TotalPaise)
        );
        CREATE INDEX IX_Invoices_Patient_CreatedAt ON dbo.Invoices(PatientId, CreatedAt DESC);
    END;

    IF OBJECT_ID('dbo.InvoiceItems', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.InvoiceItems
        (
            InvoiceItemId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InvoiceItems PRIMARY KEY,
            InvoiceId BIGINT NOT NULL,
            DescriptionSnapshot NVARCHAR(250) NOT NULL,
            Quantity INT NOT NULL,
            UnitPricePaise BIGINT NOT NULL,
            LineTotalPaise BIGINT NOT NULL,
            CONSTRAINT FK_InvoiceItems_Invoices FOREIGN KEY (InvoiceId) REFERENCES dbo.Invoices(InvoiceId),
            CONSTRAINT CK_InvoiceItems_Values CHECK (Quantity > 0 AND UnitPricePaise >= 0 AND LineTotalPaise = Quantity * UnitPricePaise)
        );
    END;

    IF OBJECT_ID('dbo.Payments', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Payments
        (
            PaymentId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Payments PRIMARY KEY,
            InvoiceId BIGINT NOT NULL,
            AmountPaise BIGINT NOT NULL,
            Method NVARCHAR(30) NOT NULL,
            Reference NVARCHAR(120) NULL,
            ReceivedByUserId BIGINT NULL,
            PaidAt DATETIME2(3) NOT NULL CONSTRAINT DF_Payments_PaidAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_Payments_Invoices FOREIGN KEY (InvoiceId) REFERENCES dbo.Invoices(InvoiceId),
            CONSTRAINT FK_Payments_Users FOREIGN KEY (ReceivedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_Payments_Amount CHECK (AmountPaise > 0),
            CONSTRAINT CK_Payments_Method CHECK (Method IN ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER'))
        );
        CREATE INDEX IX_Payments_PaidAt ON dbo.Payments(PaidAt DESC);
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('004', 'Masters, Prescriptions, Inventory, Dispensing, and Billing');

    COMMIT TRANSACTION;
    PRINT 'Migration 004 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
