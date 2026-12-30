/*
  Migration 003 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Patient Profile Extensions & Row-Version Concurrency
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration relative to Migrations 001 and 002:
  - Adds optional GuardianName NVARCHAR(120) NULL
  - Adds optional GuardianRelationship NVARCHAR(60) NULL
  - Adds optional PreferredLanguage NVARCHAR(60) NULL
  - Adds RowVersion ROWVERSION NOT NULL for hardware-guaranteed optimistic concurrency
  - Adds filtered index IX_Patients_Gender_BloodGroup for list filtering

  Note: GuardianName, GuardianRelationship, PreferredLanguage, and RowVersion
  are NOT yet used in live SQL queries until this migration is approved and applied.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 003 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.SchemaMigrations', 'U') IS NULL
    BEGIN
        THROW 50002, 'Migration 003 aborted: dbo.SchemaMigrations does not exist.', 1;
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 003 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '003')
    BEGIN
        PRINT 'Migration 003 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    IF OBJECT_ID('dbo.Patients', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 003 aborted: dbo.Patients table does not exist.', 1;
    END;

    -- 1. Optional guardian / caregiver fields
    IF COL_LENGTH('dbo.Patients', 'GuardianName') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD GuardianName NVARCHAR(120) NULL;
    END;

    IF COL_LENGTH('dbo.Patients', 'GuardianRelationship') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD GuardianRelationship NVARCHAR(60) NULL;
    END;

    -- 2. Optional preferred language for clinic communication
    IF COL_LENGTH('dbo.Patients', 'PreferredLanguage') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD PreferredLanguage NVARCHAR(60) NULL;
    END;

    -- 3. SQL Server ROWVERSION for strict optimistic concurrency control
    IF COL_LENGTH('dbo.Patients', 'RowVersion') IS NULL
    BEGIN
        ALTER TABLE dbo.Patients
            ADD RowVersion ROWVERSION NOT NULL;
    END;

    -- 4. Covering filter index for Gender & BloodGroup filtering on active list
    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.indexes
        WHERE name = 'IX_Patients_Gender_BloodGroup'
          AND object_id = OBJECT_ID('dbo.Patients')
    )
    BEGIN
        CREATE INDEX IX_Patients_Gender_BloodGroup
            ON dbo.Patients(Gender, BloodGroup)
            WHERE ArchivedAt IS NULL;
    END;

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('003', 'Patient Profile Extensions and RowVersion Concurrency');

    COMMIT TRANSACTION;

    PRINT 'Migration 003 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
