/*
  Migration 007 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Complete Prescription Management Module
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Reuses existing dbo.Prescriptions and dbo.PrescriptionItems (no duplicate tables).
  - Creates dbo.PrescriptionNumberSeq for transaction-safe RX-YYYY-00001 numbering.
  - Safely extends existing tables with COL_LENGTH checks and sp_executesql (avoids Msg 207).
  - Creates dbo.PrescriptionAmendments for audited post-finalization corrections.
  - Preserves immutable medicine/instruction snapshots so future master edits do not rewrite history.
  - Does NOT deduct inventory stock or auto-create medicine billing invoices.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 007 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 007 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '007')
    BEGIN
        PRINT 'Migration 007 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Sequence for unique server-generated prescription numbers
    IF OBJECT_ID('dbo.PrescriptionNumberSeq', 'SO') IS NULL
    BEGIN
        CREATE SEQUENCE dbo.PrescriptionNumberSeq AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE NO CACHE;
    END;

    -- 2. Ensure/extend dbo.Prescriptions
    IF OBJECT_ID('dbo.Prescriptions', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Prescriptions
        (
            PrescriptionId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Prescriptions PRIMARY KEY,
            ConsultationId BIGINT NULL,
            PatientId BIGINT NOT NULL,
            Notes NVARCHAR(4000) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Prescriptions_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Prescriptions_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_Prescriptions_Consultations FOREIGN KEY (ConsultationId) REFERENCES dbo.Consultations(ConsultationId),
            CONSTRAINT FK_Prescriptions_Patients FOREIGN KEY (PatientId) REFERENCES dbo.Patients(PatientId)
        );
    END;

    IF COL_LENGTH('dbo.Prescriptions', 'PrescriptionNumber') IS NULL
        ALTER TABLE dbo.Prescriptions ADD PrescriptionNumber NVARCHAR(32) NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'VisitId') IS NULL
        ALTER TABLE dbo.Prescriptions ADD VisitId BIGINT NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'DoctorId') IS NULL
        ALTER TABLE dbo.Prescriptions ADD DoctorId BIGINT NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'PrescriptionDate') IS NULL
        ALTER TABLE dbo.Prescriptions ADD PrescriptionDate DATE NOT NULL CONSTRAINT DF_Prescriptions_Date DEFAULT CONVERT(DATE, SYSUTCDATETIME());

    IF COL_LENGTH('dbo.Prescriptions', 'DiagnosisSnapshot') IS NULL
        ALTER TABLE dbo.Prescriptions ADD DiagnosisSnapshot NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'GeneralAdvice') IS NULL
        ALTER TABLE dbo.Prescriptions ADD GeneralAdvice NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'FollowUpDate') IS NULL
        ALTER TABLE dbo.Prescriptions ADD FollowUpDate DATE NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'AdditionalInstructions') IS NULL
        ALTER TABLE dbo.Prescriptions ADD AdditionalInstructions NVARCHAR(MAX) NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'Status') IS NULL
        ALTER TABLE dbo.Prescriptions ADD Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Prescriptions_Status DEFAULT 'DRAFT';

    IF COL_LENGTH('dbo.Prescriptions', 'FinalizedAt') IS NULL
        ALTER TABLE dbo.Prescriptions ADD FinalizedAt DATETIME2(3) NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'FinalizedByUserId') IS NULL
        ALTER TABLE dbo.Prescriptions ADD FinalizedByUserId BIGINT NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'CancelledAt') IS NULL
        ALTER TABLE dbo.Prescriptions ADD CancelledAt DATETIME2(3) NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'CancelledByUserId') IS NULL
        ALTER TABLE dbo.Prescriptions ADD CancelledByUserId BIGINT NULL;

    IF COL_LENGTH('dbo.Prescriptions', 'CancellationReason') IS NULL
        ALTER TABLE dbo.Prescriptions ADD CancellationReason NVARCHAR(500) NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Prescriptions_Number' AND object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'
            CREATE UNIQUE INDEX UX_Prescriptions_Number
            ON dbo.Prescriptions(PrescriptionNumber)
            WHERE PrescriptionNumber IS NOT NULL;
        ';

    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Prescriptions_Status' AND parent_object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Prescriptions
            ADD CONSTRAINT CK_Prescriptions_Status
            CHECK (Status IN (''DRAFT'', ''FINALIZED'', ''CANCELLED''));
        ';

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Prescriptions_Visits' AND parent_object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Prescriptions
            ADD CONSTRAINT FK_Prescriptions_Visits FOREIGN KEY (VisitId) REFERENCES dbo.Visits(VisitId);
        ';

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Prescriptions_Doctor' AND parent_object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Prescriptions
            ADD CONSTRAINT FK_Prescriptions_Doctor FOREIGN KEY (DoctorId) REFERENCES dbo.Users(UserId);
        ';

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Prescriptions_FinalizedBy' AND parent_object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Prescriptions
            ADD CONSTRAINT FK_Prescriptions_FinalizedBy FOREIGN KEY (FinalizedByUserId) REFERENCES dbo.Users(UserId);
        ';

    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Prescriptions_CancelledBy' AND parent_object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Prescriptions
            ADD CONSTRAINT FK_Prescriptions_CancelledBy FOREIGN KEY (CancelledByUserId) REFERENCES dbo.Users(UserId);
        ';

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Prescriptions_Visit' AND object_id = OBJECT_ID('dbo.Prescriptions'))
        EXEC sys.sp_executesql N'CREATE INDEX IX_Prescriptions_Visit ON dbo.Prescriptions(VisitId, Status);';

    -- 3. Ensure/extend dbo.PrescriptionItems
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
            CONSTRAINT CK_PrescriptionItems_Qty CHECK (Quantity > 0)
        );
    END;

    IF COL_LENGTH('dbo.PrescriptionItems', 'GenericNameSnapshot') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD GenericNameSnapshot NVARCHAR(180) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'StrengthSnapshot') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD StrengthSnapshot NVARCHAR(60) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'DosageFormSnapshot') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD DosageFormSnapshot NVARCHAR(60) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'FrequencyId') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD FrequencyId BIGINT NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'FrequencySnapshot') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD FrequencySnapshot NVARCHAR(120) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'RouteId') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD RouteId BIGINT NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'RouteSnapshot') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD RouteSnapshot NVARCHAR(120) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'FoodInstructionId') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD FoodInstructionId BIGINT NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'FoodInstructionSnapshot') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD FoodInstructionSnapshot NVARCHAR(120) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'AdditionalInstructions') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD AdditionalInstructions NVARCHAR(500) NULL;

    IF COL_LENGTH('dbo.PrescriptionItems', 'PharmacyType') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD PharmacyType NVARCHAR(20) NOT NULL CONSTRAINT DF_PrescriptionItems_PharmacyType DEFAULT 'IN_HOUSE';

    IF COL_LENGTH('dbo.PrescriptionItems', 'DisplayOrder') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD DisplayOrder INT NOT NULL CONSTRAINT DF_PrescriptionItems_Order DEFAULT 0;

    IF COL_LENGTH('dbo.PrescriptionItems', 'CreatedAt') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_PrescriptionItems_CreatedAt DEFAULT SYSUTCDATETIME();

    IF COL_LENGTH('dbo.PrescriptionItems', 'UpdatedAt') IS NULL
        ALTER TABLE dbo.PrescriptionItems ADD UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_PrescriptionItems_UpdatedAt DEFAULT SYSUTCDATETIME();

    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PrescriptionItems_PharmacyType' AND parent_object_id = OBJECT_ID('dbo.PrescriptionItems'))
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.PrescriptionItems
            ADD CONSTRAINT CK_PrescriptionItems_PharmacyType
            CHECK (PharmacyType IN (''IN_HOUSE'', ''EXTERNAL''));
        ';

    -- 4. Audited amendments table (never delete finalized prescriptions)
    IF OBJECT_ID('dbo.PrescriptionAmendments', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.PrescriptionAmendments
        (
            AmendmentId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PrescriptionAmendments PRIMARY KEY,
            PrescriptionId BIGINT NOT NULL,
            AmendmentReason NVARCHAR(500) NOT NULL,
            PreviousValues NVARCHAR(MAX) NULL,
            NewValues NVARCHAR(MAX) NULL,
            ChangedByUserId BIGINT NULL,
            ChangedAt DATETIME2(3) NOT NULL CONSTRAINT DF_PrescriptionAmendments_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_PrescriptionAmendments_Prescriptions FOREIGN KEY (PrescriptionId) REFERENCES dbo.Prescriptions(PrescriptionId),
            CONSTRAINT FK_PrescriptionAmendments_Users FOREIGN KEY (ChangedByUserId) REFERENCES dbo.Users(UserId)
        );
        CREATE INDEX IX_PrescriptionAmendments_Prescription ON dbo.PrescriptionAmendments(PrescriptionId, ChangedAt DESC);
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('007', 'Complete Prescription Management Module');

    COMMIT TRANSACTION;
    PRINT 'Migration 007 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
