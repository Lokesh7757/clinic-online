/*
  Migration 002
  Patient Management Enhancements
  - Adds BloodGroup and EmergencyContact columns to dbo.Patients
  - Creates dbo.PatientNumberSeq sequence for concurrency-safe patient numbers
  - Creates dbo.AuditLogs table for privacy-safe action logging
  Database: ClinicManagement
  SQL Server 2025
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.SchemaMigrations', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.SchemaMigrations
        (
            Version NVARCHAR(50) NOT NULL
                CONSTRAINT PK_SchemaMigrations PRIMARY KEY,
            MigrationName NVARCHAR(200) NOT NULL,
            AppliedAt DATETIME2(3) NOT NULL
                CONSTRAINT DF_SchemaMigrations_AppliedAt
                DEFAULT SYSUTCDATETIME()
        );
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

    -- 1. Optional BloodGroup and EmergencyContact columns on dbo.Patients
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
        ALTER TABLE dbo.Patients
            ADD CONSTRAINT CK_Patients_BloodGroup
                CHECK (BloodGroup IS NULL OR BloodGroup IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'));
    END;

    IF COL_LENGTH('dbo.Patients', 'EmergencyContact') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD EmergencyContact NVARCHAR(150) NULL;
    END;

    -- 2. Atomic sequence for permanent, non-reusable patient numbers
    IF OBJECT_ID('dbo.PatientNumberSeq', 'SO') IS NULL
    BEGIN
        CREATE SEQUENCE dbo.PatientNumberSeq
            AS BIGINT
            START WITH 1
            INCREMENT BY 1
            NO CYCLE
            NO CACHE;
    END;

    -- 3. Privacy-safe audit log table (metadata only; no clinical text or patient PII)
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

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('002', 'Patient Enhancements, PatientNumberSeq, and AuditLogs');

    COMMIT TRANSACTION;

    PRINT 'Migration 002 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
