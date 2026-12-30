/*
  Migration 002
  Complete Patient Schema
  Database: ClinicManagement
  SQL Server 2025

  Incremental, idempotent migration relative to Migration 001:
  - Confirms active database is ClinicManagement and Migration 001 is recorded.
  - Adds missing optional columns to dbo.Patients:
      * BloodGroup NVARCHAR(10) NULL (with CK_Patients_BloodGroup)
      * EmergencyContact NVARCHAR(150) NULL
  - Adds concurrency-safe dbo.PatientNumberSeq sequence (BIGINT, NO CYCLE, NO CACHE).
  - Adds privacy-safe dbo.AuditLogs table for metadata-only action auditing.
  - Preserves all existing patient records and leaves mobile numbers non-unique.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 002 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.SchemaMigrations', 'U') IS NULL
    BEGIN
        THROW 50002, 'Migration 002 aborted: dbo.SchemaMigrations does not exist. Apply Migration 001 first.', 1;
    END;

    IF NOT EXISTS
    (
        SELECT 1
        FROM dbo.SchemaMigrations
        WHERE Version = '001'
    )
    BEGIN
        THROW 50003, 'Migration 002 aborted: Migration 001 is not recorded in dbo.SchemaMigrations.', 1;
    END;

    IF EXISTS
    (
        SELECT 1
        FROM dbo.SchemaMigrations
        WHERE Version = '002'
    )
    BEGIN
        PRINT 'Migration 002 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    IF OBJECT_ID('dbo.Patients', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 002 aborted: dbo.Patients table does not exist.', 1;
    END;

    -- 1. BloodGroup column + CHECK constraint
    IF COL_LENGTH('dbo.Patients', 'BloodGroup') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD BloodGroup NVARCHAR(10) NULL;
    END;

    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = 'CK_Patients_BloodGroup'
          AND parent_object_id = OBJECT_ID('dbo.Patients')
    )
    BEGIN
        -- Compile CHECK constraint in a separate dynamic batch so SQL Server
        -- resolves BloodGroup after the preceding ALTER TABLE ADD executes.
        EXEC sys.sp_executesql N'
            ALTER TABLE dbo.Patients
                ADD CONSTRAINT CK_Patients_BloodGroup
                    CHECK (BloodGroup IS NULL OR BloodGroup IN (''A+'', ''A-'', ''B+'', ''B-'', ''AB+'', ''AB-'', ''O+'', ''O-''));
        ';
    END;

    -- 2. EmergencyContact column
    IF COL_LENGTH('dbo.Patients', 'EmergencyContact') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD EmergencyContact NVARCHAR(150) NULL;
    END;

    -- 3. Add index on ArchivedAt for fast active/archived list filtering
    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.indexes
        WHERE name = 'IX_Patients_ArchivedAt_CreatedAt'
          AND object_id = OBJECT_ID('dbo.Patients')
    )
    BEGIN
        CREATE INDEX IX_Patients_ArchivedAt_CreatedAt
            ON dbo.Patients(ArchivedAt, CreatedAt DESC);
    END;

    -- 4. Atomic sequence for permanent, non-reusable patient numbers
    IF OBJECT_ID('dbo.PatientNumberSeq', 'SO') IS NULL
    BEGIN
        CREATE SEQUENCE dbo.PatientNumberSeq
            AS BIGINT
            START WITH 1
            INCREMENT BY 1
            NO CYCLE
            NO CACHE;
    END;

    -- 5. Privacy-safe audit log table (metadata only; no clinical text or PII)
    IF OBJECT_ID('dbo.AuditLogs', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.AuditLogs
        (
            AuditLogId BIGINT IDENTITY(1,1) NOT NULL
                CONSTRAINT PK_AuditLogs PRIMARY KEY,

            UserId BIGINT NULL,
            Action NVARCHAR(40) NOT NULL,
            EntityType NVARCHAR(60) NOT NULL,
            EntityId BIGINT NULL,
            Reference NVARCHAR(120) NULL,
            CreatedAt DATETIME2(3) NOT NULL
                CONSTRAINT DF_AuditLogs_CreatedAt DEFAULT SYSUTCDATETIME(),

            CONSTRAINT FK_AuditLogs_Users
                FOREIGN KEY (UserId)
                REFERENCES dbo.Users(UserId)
        );

        CREATE INDEX IX_AuditLogs_Entity
            ON dbo.AuditLogs(EntityType, EntityId, CreatedAt DESC);

        CREATE INDEX IX_AuditLogs_CreatedAt
            ON dbo.AuditLogs(CreatedAt DESC);
    END;

    -- Record successful migration inside the same transaction
    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('002', 'Complete Patient Schema');

    COMMIT TRANSACTION;

    PRINT 'Migration 002 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
