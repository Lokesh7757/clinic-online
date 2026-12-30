/*
  Migration 009 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Complete Medicine Dispensing Management Module
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Reuses dbo.Prescriptions, dbo.PrescriptionItems, dbo.Medicines, dbo.MedicineBatches,
    dbo.InventoryStockMovements, dbo.Patients, dbo.Visits, dbo.Users, dbo.Invoices, dbo.InvoiceItems.
  - Creates DispensingNumberSeq (DISP-YYYY-00001) and MedicineReturnNumberSeq (RET-YYYY-00001).
  - Creates MedicineDispensings, MedicineDispensingItems, MedicineDispensingBatchAllocations,
    MedicineReturns, and MedicineReturnItems.
  - Safely adds DispensingItemId nullable link on dbo.InvoiceItems to prevent duplicate billing lines.
  - All monetary values use BIGINT integer paise (INR * 100). Never FLOAT.
  - Never deletes confirmed dispensing records or alters finalized prescriptions.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 009 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 009 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF OBJECT_ID('dbo.Prescriptions', 'U') IS NULL OR OBJECT_ID('dbo.PrescriptionItems', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 009 aborted: Prescription tables missing (run Migration 007 first).', 1;
    END;

    IF OBJECT_ID('dbo.MedicineBatches', 'U') IS NULL OR OBJECT_ID('dbo.InventoryStockMovements', 'U') IS NULL
    BEGIN
        THROW 50005, 'Migration 009 aborted: Inventory tables missing (run Migration 008 first).', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '009')
    BEGIN
        PRINT 'Migration 009 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Sequences
    IF OBJECT_ID('dbo.DispensingNumberSeq', 'SO') IS NULL
        CREATE SEQUENCE dbo.DispensingNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;

    IF OBJECT_ID('dbo.MedicineReturnNumberSeq', 'SO') IS NULL
        CREATE SEQUENCE dbo.MedicineReturnNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;

    -- 2. MedicineDispensings header
    IF OBJECT_ID('dbo.MedicineDispensings', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineDispensings
        (
            DispensingId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicineDispensings PRIMARY KEY,
            DispensingNumber NVARCHAR(32) NOT NULL,
            IdempotencyKey NVARCHAR(100) NULL,
            PrescriptionId BIGINT NOT NULL,
            PatientId BIGINT NOT NULL,
            VisitId BIGINT NULL,
            Status NVARCHAR(25) NOT NULL CONSTRAINT DF_MedDisp_Status DEFAULT 'CONFIRMED',
            BillingStatus NVARCHAR(25) NOT NULL CONSTRAINT DF_MedDisp_BillingStatus DEFAULT 'PENDING',
            InvoiceId BIGINT NULL,
            DispensedByUserId BIGINT NULL,
            DispensedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedDisp_DispensedAt DEFAULT SYSUTCDATETIME(),
            TotalAmountPaise BIGINT NOT NULL CONSTRAINT DF_MedDisp_Total DEFAULT 0,
            Notes NVARCHAR(1000) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedDisp_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedDisp_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_MedDisp_Number UNIQUE (DispensingNumber),
            CONSTRAINT FK_MedDisp_Prescriptions FOREIGN KEY (PrescriptionId) REFERENCES dbo.Prescriptions(PrescriptionId),
            CONSTRAINT FK_MedDisp_Patients FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId),
            CONSTRAINT FK_MedDisp_Visits FOREIGN KEY (VisitId) REFERENCES dbo.Visits(VisitId),
            CONSTRAINT FK_MedDisp_Invoices FOREIGN KEY (InvoiceId) REFERENCES dbo.Invoices(InvoiceId),
            CONSTRAINT FK_MedDisp_Users FOREIGN KEY (DispensedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_MedDisp_Status CHECK (Status IN ('DRAFT', 'CONFIRMED', 'PARTIALLY_RETURNED', 'FULLY_RETURNED', 'CANCELLED')),
            CONSTRAINT CK_MedDisp_BillingStatus CHECK (BillingStatus IN ('PENDING', 'BILLED', 'FOLLOW_UP_REQUIRED')),
            CONSTRAINT CK_MedDisp_Total CHECK (TotalAmountPaise >= 0)
        );
        CREATE UNIQUE INDEX UX_MedDisp_IdempotencyKey ON dbo.MedicineDispensings(IdempotencyKey) WHERE IdempotencyKey IS NOT NULL;
        CREATE INDEX IX_MedDisp_Prescription ON dbo.MedicineDispensings(PrescriptionId, Status);
        CREATE INDEX IX_MedDisp_Patient_Date ON dbo.MedicineDispensings(PatientId, DispensedAt DESC);
    END;

    -- 3. MedicineDispensingItems
    IF OBJECT_ID('dbo.MedicineDispensingItems', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineDispensingItems
        (
            DispensingItemId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicineDispensingItems PRIMARY KEY,
            DispensingId BIGINT NOT NULL,
            PrescriptionItemId BIGINT NOT NULL,
            MedicineId BIGINT NOT NULL,
            MedicineNameSnapshot NVARCHAR(200) NOT NULL,
            StrengthSnapshot NVARCHAR(60) NULL,
            PrescribedQuantity INT NOT NULL,
            PreviouslyDispensedQuantity INT NOT NULL CONSTRAINT DF_MedDispItems_Prev DEFAULT 0,
            DispensedQuantity INT NOT NULL,
            SellingPricePaise BIGINT NOT NULL,
            LineTotalPaise BIGINT NOT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedDispItems_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_MedDispItems_Dispensing FOREIGN KEY (DispensingId) REFERENCES dbo.MedicineDispensings(DispensingId),
            CONSTRAINT FK_MedDispItems_RxItem FOREIGN KEY (PrescriptionItemId) REFERENCES dbo.PrescriptionItems(PrescriptionItemId),
            CONSTRAINT FK_MedDispItems_Medicine FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT CK_MedDispItems_Qty CHECK (PrescribedQuantity > 0 AND PreviouslyDispensedQuantity >= 0 AND DispensedQuantity > 0),
            CONSTRAINT CK_MedDispItems_Money CHECK (SellingPricePaise >= 0 AND LineTotalPaise >= 0)
        );
        CREATE INDEX IX_MedDispItems_RxItem ON dbo.MedicineDispensingItems(PrescriptionItemId);
        CREATE INDEX IX_MedDispItems_Dispensing ON dbo.MedicineDispensingItems(DispensingId);
    END;

    -- 4. MedicineDispensingBatchAllocations
    IF OBJECT_ID('dbo.MedicineDispensingBatchAllocations', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineDispensingBatchAllocations
        (
            AllocationId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedDispBatchAlloc PRIMARY KEY,
            DispensingItemId BIGINT NOT NULL,
            BatchId BIGINT NOT NULL,
            BatchNumberSnapshot NVARCHAR(80) NOT NULL,
            ExpiryDateSnapshot DATE NOT NULL,
            QuantityDispensed INT NOT NULL,
            PurchasePricePaise BIGINT NOT NULL,
            SellingPricePaise BIGINT NOT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedDispBatchAlloc_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_MedDispBatchAlloc_Item FOREIGN KEY (DispensingItemId) REFERENCES dbo.MedicineDispensingItems(DispensingItemId),
            CONSTRAINT FK_MedDispBatchAlloc_Batch FOREIGN KEY (BatchId) REFERENCES dbo.MedicineBatches(BatchId),
            CONSTRAINT CK_MedDispBatchAlloc_Qty CHECK (QuantityDispensed > 0),
            CONSTRAINT CK_MedDispBatchAlloc_Money CHECK (PurchasePricePaise >= 0 AND SellingPricePaise >= 0)
        );
        CREATE INDEX IX_MedDispBatchAlloc_Batch ON dbo.MedicineDispensingBatchAllocations(BatchId);
    END;

    -- 5. MedicineReturns header
    IF OBJECT_ID('dbo.MedicineReturns', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineReturns
        (
            ReturnId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicineReturns PRIMARY KEY,
            ReturnNumber NVARCHAR(32) NOT NULL,
            DispensingId BIGINT NOT NULL,
            PatientId BIGINT NOT NULL,
            ReturnDate DATETIME2(3) NOT NULL CONSTRAINT DF_MedReturns_Date DEFAULT SYSUTCDATETIME(),
            ReturnReason NVARCHAR(500) NOT NULL,
            Status NVARCHAR(25) NOT NULL CONSTRAINT DF_MedReturns_Status DEFAULT 'PENDING_APPROVAL',
            TotalRefundPaise BIGINT NOT NULL CONSTRAINT DF_MedReturns_Refund DEFAULT 0,
            ProcessedByUserId BIGINT NULL,
            ApprovedByUserId BIGINT NULL,
            ApprovedAt DATETIME2(3) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedReturns_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_MedReturns_Number UNIQUE (ReturnNumber),
            CONSTRAINT FK_MedReturns_Dispensing FOREIGN KEY (DispensingId) REFERENCES dbo.MedicineDispensings(DispensingId),
            CONSTRAINT FK_MedReturns_Patients FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId),
            CONSTRAINT FK_MedReturns_ProcessedBy FOREIGN KEY (ProcessedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT FK_MedReturns_ApprovedBy FOREIGN KEY (ApprovedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_MedReturns_Status CHECK (Status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
            CONSTRAINT CK_MedReturns_Refund CHECK (TotalRefundPaise >= 0)
        );
        CREATE INDEX IX_MedReturns_Dispensing ON dbo.MedicineReturns(DispensingId);
    END;

    -- 6. MedicineReturnItems
    IF OBJECT_ID('dbo.MedicineReturnItems', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineReturnItems
        (
            ReturnItemId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicineReturnItems PRIMARY KEY,
            ReturnId BIGINT NOT NULL,
            DispensingItemId BIGINT NOT NULL,
            BatchId BIGINT NOT NULL,
            ReturnQuantity INT NOT NULL,
            Disposition NVARCHAR(20) NOT NULL,
            RefundAmountPaise BIGINT NOT NULL CONSTRAINT DF_MedRetItems_Refund DEFAULT 0,
            Reason NVARCHAR(500) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedRetItems_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_MedRetItems_Return FOREIGN KEY (ReturnId) REFERENCES dbo.MedicineReturns(ReturnId),
            CONSTRAINT FK_MedRetItems_DispItem FOREIGN KEY (DispensingItemId) REFERENCES dbo.MedicineDispensingItems(DispensingItemId),
            CONSTRAINT FK_MedRetItems_Batch FOREIGN KEY (BatchId) REFERENCES dbo.MedicineBatches(BatchId),
            CONSTRAINT CK_MedRetItems_Qty CHECK (ReturnQuantity > 0),
            CONSTRAINT CK_MedRetItems_Disp CHECK (Disposition IN ('RESTOCK', 'QUARANTINE')),
            CONSTRAINT CK_MedRetItems_Refund CHECK (RefundAmountPaise >= 0)
        );
    END;

    -- 7. Safely link dbo.InvoiceItems -> dbo.MedicineDispensingItems (idempotent billing guard)
    IF OBJECT_ID('dbo.InvoiceItems', 'U') IS NOT NULL AND COL_LENGTH('dbo.InvoiceItems', 'DispensingItemId') IS NULL
    BEGIN
        ALTER TABLE dbo.InvoiceItems ADD DispensingItemId BIGINT NULL;
    END;

    IF OBJECT_ID('dbo.InvoiceItems', 'U') IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_InvoiceItems_DispensingItem' AND parent_object_id = OBJECT_ID('dbo.InvoiceItems'))
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.InvoiceItems
            ADD CONSTRAINT FK_InvoiceItems_DispensingItem
            FOREIGN KEY (DispensingItemId) REFERENCES dbo.MedicineDispensingItems(DispensingItemId);
        ';
    END;

    IF OBJECT_ID('dbo.InvoiceItems', 'U') IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_InvoiceItems_DispensingItemId' AND object_id = OBJECT_ID('dbo.InvoiceItems'))
    BEGIN
        EXEC sys.sp_executesql N'
            CREATE UNIQUE INDEX UX_InvoiceItems_DispensingItemId
            ON dbo.InvoiceItems(DispensingItemId)
            WHERE DispensingItemId IS NOT NULL;
        ';
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('009', 'Complete Medicine Dispensing Management Module');

    COMMIT TRANSACTION;
    PRINT 'Migration 009 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
