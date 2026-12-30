/*
  Migration 010 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Phase 6: Advanced Billing, Payments, Receipts & Daily Cash Closing
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Enhances existing dbo.Invoices and dbo.Payments non-destructively (no duplicate billing system).
  - Creates PaymentReceiptNumberSeq (RCPT-YYYY-00001) and RefundNumberSeq (RFND-YYYY-00001).
  - Creates InvoiceRefunds, InvoiceAuditLogs, CashExpenses, and DailyCashClosings.
  - All monetary values use BIGINT integer paise (INR * 100). Never FLOAT.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 010 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.Invoices', 'U') IS NULL OR OBJECT_ID('dbo.Payments', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 010 aborted: Billing tables (dbo.Invoices, dbo.Payments) must exist first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '010')
    BEGIN
        PRINT 'Migration 010 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Sequences
    IF OBJECT_ID('dbo.PaymentReceiptNumberSeq', 'SO') IS NULL
        CREATE SEQUENCE dbo.PaymentReceiptNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;

    IF OBJECT_ID('dbo.RefundNumberSeq', 'SO') IS NULL
        CREATE SEQUENCE dbo.RefundNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;

    -- 2. Extend existing dbo.Invoices safely
    IF COL_LENGTH('dbo.Invoices', 'SubtotalPaise') IS NULL
        ALTER TABLE dbo.Invoices ADD SubtotalPaise BIGINT NULL;

    IF COL_LENGTH('dbo.Invoices', 'DiscountPaise') IS NULL
        ALTER TABLE dbo.Invoices ADD DiscountPaise BIGINT NOT NULL CONSTRAINT DF_Invoices_Discount DEFAULT 0;

    IF COL_LENGTH('dbo.Invoices', 'TaxPaise') IS NULL
        ALTER TABLE dbo.Invoices ADD TaxPaise BIGINT NOT NULL CONSTRAINT DF_Invoices_Tax DEFAULT 0;

    IF COL_LENGTH('dbo.Invoices', 'AdjustmentPaise') IS NULL
        ALTER TABLE dbo.Invoices ADD AdjustmentPaise BIGINT NOT NULL CONSTRAINT DF_Invoices_Adjustment DEFAULT 0;

    IF COL_LENGTH('dbo.Invoices', 'VoidReason') IS NULL
        ALTER TABLE dbo.Invoices ADD VoidReason NVARCHAR(500) NULL;

    IF COL_LENGTH('dbo.Invoices', 'VoidedByUserId') IS NULL
        ALTER TABLE dbo.Invoices ADD VoidedByUserId BIGINT NULL;

    IF COL_LENGTH('dbo.Invoices', 'Notes') IS NULL
        ALTER TABLE dbo.Invoices ADD Notes NVARCHAR(1000) NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Invoices_VoidedBy' AND parent_object_id = OBJECT_ID('dbo.Invoices'))
        EXEC sys.sp_executesql N'ALTER TABLE dbo.Invoices ADD CONSTRAINT FK_Invoices_VoidedBy FOREIGN KEY (VoidedByUserId) REFERENCES dbo.Users(UserId);';

    -- 3. Extend existing dbo.Payments safely
    IF COL_LENGTH('dbo.Payments', 'ReceiptNumber') IS NULL
        ALTER TABLE dbo.Payments ADD ReceiptNumber NVARCHAR(32) NULL;

    IF COL_LENGTH('dbo.Payments', 'IdempotencyKey') IS NULL
        ALTER TABLE dbo.Payments ADD IdempotencyKey NVARCHAR(100) NULL;

    IF COL_LENGTH('dbo.Payments', 'Notes') IS NULL
        ALTER TABLE dbo.Payments ADD Notes NVARCHAR(500) NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Payments_ReceiptNumber' AND object_id = OBJECT_ID('dbo.Payments'))
        EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_Payments_ReceiptNumber ON dbo.Payments(ReceiptNumber) WHERE ReceiptNumber IS NOT NULL;';

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Payments_IdempotencyKey' AND object_id = OBJECT_ID('dbo.Payments'))
        EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_Payments_IdempotencyKey ON dbo.Payments(IdempotencyKey) WHERE IdempotencyKey IS NOT NULL;';

    -- 4. InvoiceRefunds
    IF OBJECT_ID('dbo.InvoiceRefunds', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.InvoiceRefunds
        (
            RefundId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InvoiceRefunds PRIMARY KEY,
            RefundNumber NVARCHAR(32) NOT NULL,
            InvoiceId BIGINT NOT NULL,
            PatientId BIGINT NOT NULL,
            AmountPaise BIGINT NOT NULL,
            Method NVARCHAR(30) NOT NULL,
            Reference NVARCHAR(120) NULL,
            Reason NVARCHAR(500) NOT NULL,
            ProcessedByUserId BIGINT NULL,
            RefundedAt DATETIME2(3) NOT NULL CONSTRAINT DF_InvoiceRefunds_At DEFAULT SYSUTCDATETIME(),
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_InvoiceRefunds_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_InvoiceRefunds_Number UNIQUE (RefundNumber),
            CONSTRAINT FK_InvoiceRefunds_Invoice FOREIGN KEY (InvoiceId) REFERENCES dbo.Invoices(InvoiceId),
            CONSTRAINT FK_InvoiceRefunds_Patient FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId),
            CONSTRAINT FK_InvoiceRefunds_User FOREIGN KEY (ProcessedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_InvoiceRefunds_Amount CHECK (AmountPaise > 0)
        );
        CREATE INDEX IX_InvoiceRefunds_Invoice ON dbo.InvoiceRefunds(InvoiceId, RefundedAt DESC);
        CREATE INDEX IX_InvoiceRefunds_Date ON dbo.InvoiceRefunds(RefundedAt DESC);
    END;

    -- 5. InvoiceAuditLogs
    IF OBJECT_ID('dbo.InvoiceAuditLogs', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.InvoiceAuditLogs
        (
            AuditId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_InvoiceAuditLogs PRIMARY KEY,
            InvoiceId BIGINT NOT NULL,
            Action NVARCHAR(40) NOT NULL,
            PreviousTotalPaise BIGINT NULL,
            NewTotalPaise BIGINT NULL,
            Reason NVARCHAR(500) NULL,
            ActorUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_InvoiceAuditLogs_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_InvoiceAuditLogs_Invoice FOREIGN KEY (InvoiceId) REFERENCES dbo.Invoices(InvoiceId),
            CONSTRAINT FK_InvoiceAuditLogs_User FOREIGN KEY (ActorUserId) REFERENCES dbo.Users(UserId)
        );
        CREATE INDEX IX_InvoiceAuditLogs_Invoice ON dbo.InvoiceAuditLogs(InvoiceId, CreatedAt DESC);
    END;

    -- 6. CashExpenses
    IF OBJECT_ID('dbo.CashExpenses', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.CashExpenses
        (
            ExpenseId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CashExpenses PRIMARY KEY,
            ExpenseDate DATE NOT NULL,
            Category NVARCHAR(80) NOT NULL,
            Description NVARCHAR(300) NOT NULL,
            AmountPaise BIGINT NOT NULL,
            RecordedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_CashExpenses_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_CashExpenses_User FOREIGN KEY (RecordedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_CashExpenses_Amount CHECK (AmountPaise > 0)
        );
        CREATE INDEX IX_CashExpenses_Date ON dbo.CashExpenses(ExpenseDate DESC);
    END;

    -- 7. DailyCashClosings
    IF OBJECT_ID('dbo.DailyCashClosings', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.DailyCashClosings
        (
            ClosingId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyCashClosings PRIMARY KEY,
            ClosingDate DATE NOT NULL,
            OpeningCashPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Opening DEFAULT 0,
            CashCollectedPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Cash DEFAULT 0,
            UpiCollectedPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Upi DEFAULT 0,
            CardCollectedPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Card DEFAULT 0,
            BankCollectedPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Bank DEFAULT 0,
            OtherCollectedPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Other DEFAULT 0,
            CashRefundsPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Refunds DEFAULT 0,
            CashExpensesPaise BIGINT NOT NULL CONSTRAINT DF_CashClose_Expenses DEFAULT 0,
            ExpectedCashPaise BIGINT NOT NULL,
            ActualCashPaise BIGINT NOT NULL,
            VariancePaise BIGINT NOT NULL,
            VarianceReason NVARCHAR(500) NULL,
            Notes NVARCHAR(1000) NULL,
            ClosedByUserId BIGINT NULL,
            ClosedAt DATETIME2(3) NOT NULL CONSTRAINT DF_CashClose_ClosedAt DEFAULT SYSUTCDATETIME(),
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_CashClose_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_DailyCashClosings_Date UNIQUE (ClosingDate),
            CONSTRAINT FK_DailyCashClosings_User FOREIGN KEY (ClosedByUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT CK_DailyCashClosings_NonNeg CHECK (OpeningCashPaise >= 0 AND ActualCashPaise >= 0)
        );
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('010', 'Phase 6 Advanced Billing, Refunds, Receipts & Daily Cash Closing');

    COMMIT TRANSACTION;
    PRINT 'Migration 010 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
