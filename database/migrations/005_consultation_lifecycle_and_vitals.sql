/*
  Migration 005 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Consultation Lifecycle, Extended Clinical Notes, Amendments, and Vitals BMI
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration relative to Migrations 001 and 002:
  - Extends existing dbo.Consultations and dbo.Vitals (no duplicate patient/visit tables).
  - Adds dbo.ConsultationAmendments for audited corrections after finalization.
  - Uses sp_executesql for CHECK constraints referencing newly added columns (avoids Msg 207).
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 005 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 005 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '005')
    BEGIN
        PRINT 'Migration 005 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Extend dbo.Consultations with lifecycle & structured clinical fields
    IF COL_LENGTH('dbo.Consultations', 'Status') IS NULL
        ALTER TABLE dbo.Consultations ADD Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Consultations_Status DEFAULT 'DRAFT';

    IF COL_LENGTH('dbo.Consultations', 'SymptomDuration') IS NULL
        ALTER TABLE dbo.Consultations ADD SymptomDuration NVARCHAR(160) NULL;

    IF COL_LENGTH('dbo.Consultations', 'HistoryOfPresentIllness') IS NULL
        ALTER TABLE dbo.Consultations ADD HistoryOfPresentIllness NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Consultations', 'MedicalHistory') IS NULL
        ALTER TABLE dbo.Consultations ADD MedicalHistory NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Consultations', 'ProvisionalDiagnosis') IS NULL
        ALTER TABLE dbo.Consultations ADD ProvisionalDiagnosis NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Consultations', 'TreatmentAdvice') IS NULL
        ALTER TABLE dbo.Consultations ADD TreatmentAdvice NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Consultations', 'FollowUpDate') IS NULL
        ALTER TABLE dbo.Consultations ADD FollowUpDate DATE NULL;

    IF COL_LENGTH('dbo.Consultations', 'CreatedByUserId') IS NULL
        ALTER TABLE dbo.Consultations ADD CreatedByUserId BIGINT NULL;

    IF COL_LENGTH('dbo.Consultations', 'UpdatedByUserId') IS NULL
        ALTER TABLE dbo.Consultations ADD UpdatedByUserId BIGINT NULL;

    IF COL_LENGTH('dbo.Consultations', 'FinalizedByUserId') IS NULL
        ALTER TABLE dbo.Consultations ADD FinalizedByUserId BIGINT NULL;

    IF COL_LENGTH('dbo.Consultations', 'FinalizedAt') IS NULL
        ALTER TABLE dbo.Consultations ADD FinalizedAt DATETIME2(3) NULL;

    IF COL_LENGTH('dbo.Consultations', 'CorrectionCount') IS NULL
        ALTER TABLE dbo.Consultations ADD CorrectionCount INT NOT NULL CONSTRAINT DF_Consultations_CorrectionCount DEFAULT 0;

    -- Check constraints via dynamic SQL so SQL Server resolves newly added columns
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Consultations_Status' AND parent_object_id = OBJECT_ID('dbo.Consultations'))
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Consultations
            ADD CONSTRAINT CK_Consultations_Status
            CHECK (Status IN (''DRAFT'', ''IN_PROGRESS'', ''FINALIZED''));
        ';
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Consultations_CreatedBy' AND parent_object_id = OBJECT_ID('dbo.Consultations'))
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Consultations
            ADD CONSTRAINT FK_Consultations_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES dbo.Users(UserId);
        ';
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Consultations_UpdatedBy' AND parent_object_id = OBJECT_ID('dbo.Consultations'))
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Consultations
            ADD CONSTRAINT FK_Consultations_UpdatedBy FOREIGN KEY (UpdatedByUserId) REFERENCES dbo.Users(UserId);
        ';
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Consultations_FinalizedBy' AND parent_object_id = OBJECT_ID('dbo.Consultations'))
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Consultations
            ADD CONSTRAINT FK_Consultations_FinalizedBy FOREIGN KEY (FinalizedByUserId) REFERENCES dbo.Users(UserId);
        ';
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Consultations_Status_UpdatedAt' AND object_id = OBJECT_ID('dbo.Consultations'))
    BEGIN
        EXEC sys.sp_executesql N'
            CREATE INDEX IX_Consultations_Status_UpdatedAt
            ON dbo.Consultations(Status, UpdatedAt DESC);
        ';
    END;

    -- 2. Extend dbo.Vitals with BMI and recorder audit
    IF COL_LENGTH('dbo.Vitals', 'Bmi') IS NULL
        ALTER TABLE dbo.Vitals ADD Bmi DECIMAL(5,2) NULL;

    IF COL_LENGTH('dbo.Vitals', 'RecordedByUserId') IS NULL
        ALTER TABLE dbo.Vitals ADD RecordedByUserId BIGINT NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Vitals_RecordedBy' AND parent_object_id = OBJECT_ID('dbo.Vitals'))
    BEGIN
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Vitals
            ADD CONSTRAINT FK_Vitals_RecordedBy FOREIGN KEY (RecordedByUserId) REFERENCES dbo.Users(UserId);
        ';
    END;

    -- 3. Audited post-finalization amendments (never delete finalized records)
    IF OBJECT_ID('dbo.ConsultationAmendments', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.ConsultationAmendments
        (
            AmendmentId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ConsultationAmendments PRIMARY KEY,
            ConsultationId BIGINT NOT NULL,
            AmendedByUserId BIGINT NULL,
            Reason NVARCHAR(500) NOT NULL,
            PreviousDiagnosis NVARCHAR(MAX) NULL,
            NewDiagnosis NVARCHAR(MAX) NULL,
            PreviousNotes NVARCHAR(MAX) NULL,
            NewNotes NVARCHAR(MAX) NULL,
            PreviousTreatmentAdvice NVARCHAR(MAX) NULL,
            NewTreatmentAdvice NVARCHAR(MAX) NULL,
            AmendedAt DATETIME2(3) NOT NULL CONSTRAINT DF_ConsultationAmendments_AmendedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_ConsultationAmendments_Consultations FOREIGN KEY (ConsultationId) REFERENCES dbo.Consultations(ConsultationId),
            CONSTRAINT FK_ConsultationAmendments_Users FOREIGN KEY (AmendedByUserId) REFERENCES dbo.Users(UserId)
        );
        CREATE INDEX IX_ConsultationAmendments_Consultation ON dbo.ConsultationAmendments(ConsultationId, AmendedAt DESC);
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('005', 'Consultation Lifecycle, Extended Clinical Notes, Amendments, and Vitals BMI');

    COMMIT TRANSACTION;
    PRINT 'Migration 005 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
