/*
  Migration 012 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  CLINIC-104: Centralized Clinic Settings & Preferences
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Extends existing dbo.ClinicSettings (reuses Migration 001 table, preserves all existing rows).
  - Creates dbo.ClinicSettingsAuditLogs for immutable settings change history.
  - Does NOT drop any tables, reset data, or modify historical invoices/clinical records.

  Rollback instructions (run only after backup):
    DROP TABLE IF EXISTS dbo.ClinicSettingsAuditLogs;
    -- Optionally drop added columns on dbo.ClinicSettings if reverting completely.
    DELETE FROM dbo.SchemaMigrations WHERE Version = '012';
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 012 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.ClinicSettings', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 012 aborted: dbo.ClinicSettings must exist first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '012')
    BEGIN
        PRINT 'Migration 012 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    IF COL_LENGTH('dbo.ClinicSettings', 'DoctorQualifications') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DoctorQualifications NVARCHAR(200) NULL;
    IF COL_LENGTH('dbo.ClinicSettings', 'LogoUrl') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD LogoUrl NVARCHAR(500) NULL;
    IF COL_LENGTH('dbo.ClinicSettings', 'OpeningHours') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD OpeningHours NVARCHAR(160) NULL;
    IF COL_LENGTH('dbo.ClinicSettings', 'WorkingDays') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD WorkingDays NVARCHAR(160) NULL;
    IF COL_LENGTH('dbo.ClinicSettings', 'DateFormat') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DateFormat NVARCHAR(30) NOT NULL CONSTRAINT DF_CS_DateFormat DEFAULT 'DD/MM/YYYY';
    IF COL_LENGTH('dbo.ClinicSettings', 'TimeFormat') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD TimeFormat NVARCHAR(10) NOT NULL CONSTRAINT DF_CS_TimeFormat DEFAULT '12h';
    IF COL_LENGTH('dbo.ClinicSettings', 'DefaultLanguage') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DefaultLanguage NVARCHAR(20) NOT NULL CONSTRAINT DF_CS_DefaultLang DEFAULT 'en';
    IF COL_LENGTH('dbo.ClinicSettings', 'TokenPrefix') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD TokenPrefix NVARCHAR(16) NOT NULL CONSTRAINT DF_CS_TokenPrefix DEFAULT '';
    IF COL_LENGTH('dbo.ClinicSettings', 'DailyTokenResetEnabled') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DailyTokenResetEnabled BIT NOT NULL CONSTRAINT DF_CS_TokenReset DEFAULT 1;
    IF COL_LENGTH('dbo.ClinicSettings', 'AllowWalkIns') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD AllowWalkIns BIT NOT NULL CONSTRAINT DF_CS_AllowWalkIns DEFAULT 1;
    IF COL_LENGTH('dbo.ClinicSettings', 'DefaultConsultationFeePaise') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DefaultConsultationFeePaise BIGINT NOT NULL CONSTRAINT DF_CS_ConsultFee DEFAULT 50000;
    IF COL_LENGTH('dbo.ClinicSettings', 'FollowUpFeePaise') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD FollowUpFeePaise BIGINT NOT NULL CONSTRAINT DF_CS_FollowUpFee DEFAULT 25000;
    IF COL_LENGTH('dbo.ClinicSettings', 'FollowUpValidityDays') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD FollowUpValidityDays INT NOT NULL CONSTRAINT DF_CS_FollowUpDays DEFAULT 7;
    IF COL_LENGTH('dbo.ClinicSettings', 'PrescriptionFooter') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD PrescriptionFooter NVARCHAR(500) NULL;
    IF COL_LENGTH('dbo.ClinicSettings', 'ReceiptFooter') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD ReceiptFooter NVARCHAR(500) NULL;
    IF COL_LENGTH('dbo.ClinicSettings', 'DefaultLowStockThreshold') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DefaultLowStockThreshold INT NOT NULL CONSTRAINT DF_CS_LowStock DEFAULT 10;
    IF COL_LENGTH('dbo.ClinicSettings', 'ExpiryAlertDays') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD ExpiryAlertDays INT NOT NULL CONSTRAINT DF_CS_ExpiryDays DEFAULT 30;
    IF COL_LENGTH('dbo.ClinicSettings', 'DefaultMedicineUnit') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DefaultMedicineUnit NVARCHAR(40) NOT NULL CONSTRAINT DF_CS_MedUnit DEFAULT 'Tablet';
    IF COL_LENGTH('dbo.ClinicSettings', 'DiscountEnabled') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DiscountEnabled BIT NOT NULL CONSTRAINT DF_CS_DiscountEnabled DEFAULT 1;
    IF COL_LENGTH('dbo.ClinicSettings', 'MaxDiscountPercent') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD MaxDiscountPercent DECIMAL(5,2) NOT NULL CONSTRAINT DF_CS_MaxDiscount DEFAULT 20.00;
    IF COL_LENGTH('dbo.ClinicSettings', 'TaxEnabled') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD TaxEnabled BIT NOT NULL CONSTRAINT DF_CS_TaxEnabled DEFAULT 0;
    IF COL_LENGTH('dbo.ClinicSettings', 'DefaultTaxPercent') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD DefaultTaxPercent DECIMAL(5,2) NOT NULL CONSTRAINT DF_CS_TaxPct DEFAULT 0.00;
    IF COL_LENGTH('dbo.ClinicSettings', 'UpdatedByUserId') IS NULL
        ALTER TABLE dbo.ClinicSettings ADD UpdatedByUserId BIGINT NULL;

    IF OBJECT_ID('dbo.ClinicSettingsAuditLogs', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.ClinicSettingsAuditLogs
        (
            AuditId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ClinicSettingsAuditLogs PRIMARY KEY,
            ActorUserId BIGINT NULL,
            Section NVARCHAR(40) NOT NULL,
            ChangesJson NVARCHAR(MAX) NOT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_CSAudit_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_CSAudit_Actor FOREIGN KEY (ActorUserId) REFERENCES dbo.Users(UserId)
        );
        CREATE INDEX IX_CSAudit_CreatedAt ON dbo.ClinicSettingsAuditLogs(CreatedAt DESC);
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('012', 'CLINIC-104 Centralized Clinic Settings and Audit Logs');

    COMMIT TRANSACTION;
    PRINT 'Migration 012 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
