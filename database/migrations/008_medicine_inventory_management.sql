/*
  Migration 008 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Complete Medicine Inventory Management
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Reuses existing dbo.Medicines (no duplicate medicine master tables).
  - Creates PurchaseNumberSeq (PUR-YYYY-00001) and AdjustmentNumberSeq (ADJ-YYYY-00001).
  - Creates Suppliers, MedicineInventorySettings, MedicinePurchases, MedicinePurchaseItems,
    MedicineBatches, InventoryStockMovements, StockAdjustments, and MedicinePriceHistory.
  - All monetary amounts use BIGINT integer paise (INR * 100). Never FLOAT.
  - Never deletes historical purchases, batches, or stock movements.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 008 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 008 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF OBJECT_ID('dbo.Medicines', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 008 aborted: dbo.Medicines must exist first (run Migration 004 or 006).', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '008')
    BEGIN
        PRINT 'Migration 008 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Sequences
    IF OBJECT_ID('dbo.PurchaseNumberSeq', 'SO') IS NULL
        CREATE SEQUENCE dbo.PurchaseNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;

    IF OBJECT_ID('dbo.AdjustmentNumberSeq', 'SO') IS NULL
        CREATE SEQUENCE dbo.AdjustmentNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;

    -- 2. Suppliers
    IF OBJECT_ID('dbo.Suppliers', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Suppliers
        (
            SupplierId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Suppliers PRIMARY KEY,
            SupplierName NVARCHAR(180) NOT NULL,
            ContactPerson NVARCHAR(120) NULL,
            MobileNumber NVARCHAR(32) NULL,
            AlternatePhone NVARCHAR(32) NULL,
            Email NVARCHAR(254) NULL,
            GSTIN NVARCHAR(20) NULL,
            Address NVARCHAR(500) NULL,
            City NVARCHAR(100) NULL,
            State NVARCHAR(100) NULL,
            Pincode NVARCHAR(20) NULL,
            Notes NVARCHAR(1000) NULL,
            IsActive BIT NOT NULL CONSTRAINT DF_Suppliers_IsActive DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Suppliers_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Suppliers_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Suppliers_Name UNIQUE (SupplierName)
        );
        CREATE INDEX IX_Suppliers_Active_Name ON dbo.Suppliers(IsActive, SupplierName);
    END;

    -- 3. Per-medicine low-stock alert settings (linked to existing dbo.Medicines)
    IF OBJECT_ID('dbo.MedicineInventorySettings', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineInventorySettings
        (
            SettingId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicineInventorySettings PRIMARY KEY,
            MedicineId BIGINT NOT NULL,
            MinimumStockLevel INT NOT NULL CONSTRAINT DF_MedInvSettings_Min DEFAULT 10,
            ReorderQuantity INT NOT NULL CONSTRAINT DF_MedInvSettings_Reorder DEFAULT 20,
            IsActive BIT NOT NULL CONSTRAINT DF_MedInvSettings_Active DEFAULT 1,
            UpdatedByUserId BIGINT NULL,
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedInvSettings_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_MedInvSettings_Medicine UNIQUE (MedicineId),
            CONSTRAINT FK_MedInvSettings_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT FK_MedInvSettings_Users FOREIGN KEY (UpdatedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_MedInvSettings_NonNeg CHECK (MinimumStockLevel >= 0 AND ReorderQuantity >= 0)
        );
    END;

    -- 4. Medicine Purchases Header
    IF OBJECT_ID('dbo.MedicinePurchases', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicinePurchases
        (
            PurchaseId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicinePurchases PRIMARY KEY,
            PurchaseNumber NVARCHAR(32) NOT NULL,
            SupplierId BIGINT NOT NULL,
            SupplierInvoiceNumber NVARCHAR(80) NULL,
            PurchaseDate DATE NOT NULL,
            InvoiceDate DATE NULL,
            PaymentStatus NVARCHAR(20) NOT NULL CONSTRAINT DF_MedPurchases_PayStatus DEFAULT 'PENDING',
            Status NVARCHAR(20) NOT NULL CONSTRAINT DF_MedPurchases_Status DEFAULT 'DRAFT',
            SubtotalPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchases_Subtotal DEFAULT 0,
            DiscountPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchases_Discount DEFAULT 0,
            TaxPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchases_Tax DEFAULT 0,
            OtherChargesPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchases_Other DEFAULT 0,
            GrandTotalPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchases_Total DEFAULT 0,
            Notes NVARCHAR(1000) NULL,
            CreatedByUserId BIGINT NULL,
            ConfirmedByUserId BIGINT NULL,
            ConfirmedAt DATETIME2(3) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedPurchases_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedPurchases_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_MedPurchases_Number UNIQUE (PurchaseNumber),
            CONSTRAINT FK_MedPurchases_Suppliers FOREIGN KEY (SupplierId) REFERENCES dbo.Suppliers(SupplierId),
            CONSTRAINT FK_MedPurchases_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT FK_MedPurchases_ConfirmedBy FOREIGN KEY (ConfirmedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_MedPurchases_Status CHECK (Status IN ('DRAFT', 'RECEIVED', 'CANCELLED')),
            CONSTRAINT CK_MedPurchases_PayStatus CHECK (PaymentStatus IN ('PENDING', 'PARTIAL', 'PAID')),
            CONSTRAINT CK_MedPurchases_Amounts CHECK (SubtotalPaise >= 0 AND DiscountPaise >= 0 AND TaxPaise >= 0 AND OtherChargesPaise >= 0 AND GrandTotalPaise >= 0)
        );
        CREATE INDEX IX_MedPurchases_Supplier_Date ON dbo.MedicinePurchases(SupplierId, PurchaseDate DESC);
        CREATE INDEX IX_MedPurchases_Status_Date ON dbo.MedicinePurchases(Status, PurchaseDate DESC);
    END;

    -- 5. Medicine Purchase Line Items
    IF OBJECT_ID('dbo.MedicinePurchaseItems', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicinePurchaseItems
        (
            PurchaseItemId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicinePurchaseItems PRIMARY KEY,
            PurchaseId BIGINT NOT NULL,
            MedicineId BIGINT NOT NULL,
            BatchNumber NVARCHAR(80) NOT NULL,
            ManufacturingDate DATE NULL,
            ExpiryDate DATE NOT NULL,
            PurchasedQuantity INT NOT NULL,
            FreeQuantity INT NOT NULL CONSTRAINT DF_MedPurchItems_Free DEFAULT 0,
            ReceivedQuantity INT NOT NULL,
            PurchaseRatePaise BIGINT NOT NULL,
            SellingPricePaise BIGINT NOT NULL,
            MrpPaise BIGINT NULL,
            DiscountPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchItems_Discount DEFAULT 0,
            TaxRate DECIMAL(5,2) NOT NULL CONSTRAINT DF_MedPurchItems_TaxRate DEFAULT 0,
            TaxAmountPaise BIGINT NOT NULL CONSTRAINT DF_MedPurchItems_Tax DEFAULT 0,
            LineTotalPaise BIGINT NOT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedPurchItems_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_MedPurchItems_Purchases FOREIGN KEY (PurchaseId) REFERENCES dbo.MedicinePurchases(PurchaseId),
            CONSTRAINT FK_MedPurchItems_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT CK_MedPurchItems_Qty CHECK (PurchasedQuantity > 0 AND FreeQuantity >= 0 AND ReceivedQuantity = PurchasedQuantity + FreeQuantity),
            CONSTRAINT CK_MedPurchItems_Money CHECK (PurchaseRatePaise >= 0 AND SellingPricePaise >= 0 AND DiscountPaise >= 0 AND TaxAmountPaise >= 0 AND LineTotalPaise >= 0)
        );
    END;

    -- 6. Traceable Inventory Batches
    IF OBJECT_ID('dbo.MedicineBatches', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicineBatches
        (
            BatchId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicineBatches PRIMARY KEY,
            MedicineId BIGINT NOT NULL,
            SupplierId BIGINT NOT NULL,
            PurchaseId BIGINT NOT NULL,
            PurchaseItemId BIGINT NULL,
            BatchNumber NVARCHAR(80) NOT NULL,
            ManufacturingDate DATE NULL,
            ExpiryDate DATE NOT NULL,
            ReceivedQuantity INT NOT NULL,
            AvailableQuantity INT NOT NULL,
            PurchaseRatePaise BIGINT NOT NULL,
            SellingPricePaise BIGINT NOT NULL,
            MrpPaise BIGINT NULL,
            IsActive BIT NOT NULL CONSTRAINT DF_MedBatches_Active DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedBatches_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_MedBatches_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_MedBatches_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT FK_MedBatches_Suppliers FOREIGN KEY (SupplierId) REFERENCES dbo.Suppliers(SupplierId),
            CONSTRAINT FK_MedBatches_Purchases FOREIGN KEY (PurchaseId) REFERENCES dbo.MedicinePurchases(PurchaseId),
            CONSTRAINT CK_MedBatches_Qty CHECK (ReceivedQuantity >= 0 AND AvailableQuantity >= 0),
            CONSTRAINT CK_MedBatches_Money CHECK (PurchaseRatePaise >= 0 AND SellingPricePaise >= 0)
        );
        CREATE INDEX IX_MedBatches_Medicine_Expiry ON dbo.MedicineBatches(MedicineId, IsActive, ExpiryDate ASC);
        CREATE INDEX IX_MedBatches_BatchNumber ON dbo.MedicineBatches(BatchNumber);
    END;

    -- 7. Auditable Stock Movement Ledger
    IF OBJECT_ID('dbo.InventoryStockMovements', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.InventoryStockMovements
        (
            MovementId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InventoryStockMovements PRIMARY KEY,
            MedicineId BIGINT NOT NULL,
            BatchId BIGINT NOT NULL,
            MovementType NVARCHAR(30) NOT NULL,
            QuantityIn INT NOT NULL CONSTRAINT DF_InvMov_In DEFAULT 0,
            QuantityOut INT NOT NULL CONSTRAINT DF_InvMov_Out DEFAULT 0,
            BalanceAfter INT NOT NULL,
            ReferenceType NVARCHAR(40) NULL,
            ReferenceId NVARCHAR(64) NULL,
            Reason NVARCHAR(500) NULL,
            Notes NVARCHAR(1000) NULL,
            CreatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_InvMov_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_InvMov_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT FK_InvMov_Batches FOREIGN KEY (BatchId) REFERENCES dbo.MedicineBatches(BatchId),
            CONSTRAINT FK_InvMov_Users FOREIGN KEY (CreatedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_InvMov_Type CHECK (MovementType IN (
                'PURCHASE_RECEIVED', 'DISPENSED', 'SUPPLIER_RETURN',
                'STOCK_ADJUSTMENT_IN', 'STOCK_ADJUSTMENT_OUT',
                'EXPIRED_WRITE_OFF', 'DAMAGED_WRITE_OFF', 'DISPENSING_REVERSAL'
            )),
            CONSTRAINT CK_InvMov_Qty CHECK (QuantityIn >= 0 AND QuantityOut >= 0 AND BalanceAfter >= 0)
        );
        CREATE INDEX IX_InvMov_Medicine_At ON dbo.InventoryStockMovements(MedicineId, CreatedAt DESC);
        CREATE INDEX IX_InvMov_Batch_At ON dbo.InventoryStockMovements(BatchId, CreatedAt DESC);
    END;

    -- 8. Controlled Stock Adjustments
    IF OBJECT_ID('dbo.StockAdjustments', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.StockAdjustments
        (
            AdjustmentId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_StockAdjustments PRIMARY KEY,
            AdjustmentNumber NVARCHAR(32) NOT NULL,
            MedicineId BIGINT NOT NULL,
            BatchId BIGINT NOT NULL,
            AdjustmentType NVARCHAR(30) NOT NULL,
            Quantity INT NOT NULL,
            Reason NVARCHAR(500) NOT NULL,
            Notes NVARCHAR(1000) NULL,
            Status NVARCHAR(20) NOT NULL CONSTRAINT DF_StockAdj_Status DEFAULT 'APPROVED',
            CreatedByUserId BIGINT NULL,
            ApprovedByUserId BIGINT NULL,
            ApprovedAt DATETIME2(3) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_StockAdj_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_StockAdj_Number UNIQUE (AdjustmentNumber),
            CONSTRAINT FK_StockAdj_Medicines FOREIGN KEY (MedicineId) REFERENCES dbo.Medicines(MedicineId),
            CONSTRAINT FK_StockAdj_Batches FOREIGN KEY (BatchId) REFERENCES dbo.MedicineBatches(BatchId),
            CONSTRAINT FK_StockAdj_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT FK_StockAdj_ApprovedBy FOREIGN KEY (ApprovedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_StockAdj_Qty CHECK (Quantity > 0),
            CONSTRAINT CK_StockAdj_Type CHECK (AdjustmentType IN (
                'STOCK_ADJUSTMENT_IN', 'STOCK_ADJUSTMENT_OUT',
                'EXPIRED_WRITE_OFF', 'DAMAGED_WRITE_OFF', 'SUPPLIER_RETURN'
            ))
        );
    END;

    -- 9. Selling Price Audit History
    IF OBJECT_ID('dbo.MedicinePriceHistory', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.MedicinePriceHistory
        (
            PriceHistoryId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MedicinePriceHistory PRIMARY KEY,
            BatchId BIGINT NOT NULL,
            PreviousSellingPricePaise BIGINT NOT NULL,
            NewSellingPricePaise BIGINT NOT NULL,
            Reason NVARCHAR(500) NULL,
            ChangedByUserId BIGINT NULL,
            ChangedAt DATETIME2(3) NOT NULL CONSTRAINT DF_PriceHist_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_PriceHist_Batches FOREIGN KEY (BatchId) REFERENCES dbo.MedicineBatches(BatchId),
            CONSTRAINT FK_PriceHist_Users FOREIGN KEY (ChangedByUserId) REFERENCES dbo.Users(UserId)
        );
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('008', 'Complete Medicine Inventory Management');

    COMMIT TRANSACTION;
    PRINT 'Migration 008 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
