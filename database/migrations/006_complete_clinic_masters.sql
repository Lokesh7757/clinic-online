/*
  Migration 006 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  Complete Clinic Masters: Medicines, Diseases, Symptoms, Dosages, Frequencies,
  Routes of Administration, and Food Instructions.
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Reuses existing dbo.Medicines, dbo.Diseases, and dbo.Symptoms (no duplicate tables).
  - Safely extends existing tables using COL_LENGTH checks and sp_executesql.
  - Creates missing reference master tables only.
  - Seeds standard non-patient clinical reference options idempotently without overwriting edits.
  - Never stores patient-specific prescriptions or inventory stock quantities in Medicine Master.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 006 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '001')
       OR NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '002')
    BEGIN
        THROW 50003, 'Migration 006 aborted: Migrations 001 and 002 must both be recorded first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '006')
    BEGIN
        PRINT 'Migration 006 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Ensure/extend dbo.Medicines
    IF OBJECT_ID('dbo.Medicines', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Medicines
        (
            MedicineId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Medicines PRIMARY KEY,
            Name NVARCHAR(180) NOT NULL,
            GenericName NVARCHAR(180) NULL,
            BrandName NVARCHAR(180) NULL,
            Category NVARCHAR(60) NULL,
            Form NVARCHAR(60) NULL,
            Strength NVARCHAR(60) NULL,
            DefaultRoute NVARCHAR(80) NULL,
            Manufacturer NVARCHAR(160) NULL,
            Description NVARCHAR(1000) NULL,
            UnitId BIGINT NULL,
            ReorderLevel INT NOT NULL CONSTRAINT DF_Medicines_ReorderLevel DEFAULT 10,
            DefaultUnitPricePaise BIGINT NOT NULL CONSTRAINT DF_Medicines_Price DEFAULT 0,
            Active BIT NOT NULL CONSTRAINT DF_Medicines_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Medicines_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Medicines_UpdatedAt DEFAULT SYSUTCDATETIME()
        );
    END;

    IF COL_LENGTH('dbo.Medicines', 'BrandName') IS NULL
        ALTER TABLE dbo.Medicines ADD BrandName NVARCHAR(180) NULL;
    IF COL_LENGTH('dbo.Medicines', 'Category') IS NULL
        ALTER TABLE dbo.Medicines ADD Category NVARCHAR(60) NULL;
    IF COL_LENGTH('dbo.Medicines', 'DefaultRoute') IS NULL
        ALTER TABLE dbo.Medicines ADD DefaultRoute NVARCHAR(80) NULL;
    IF COL_LENGTH('dbo.Medicines', 'Manufacturer') IS NULL
        ALTER TABLE dbo.Medicines ADD Manufacturer NVARCHAR(160) NULL;
    IF COL_LENGTH('dbo.Medicines', 'Description') IS NULL
        ALTER TABLE dbo.Medicines ADD Description NVARCHAR(1000) NULL;
    IF COL_LENGTH('dbo.Medicines', 'CreatedByUserId') IS NULL
        ALTER TABLE dbo.Medicines ADD CreatedByUserId BIGINT NULL;
    IF COL_LENGTH('dbo.Medicines', 'UpdatedByUserId') IS NULL
        ALTER TABLE dbo.Medicines ADD UpdatedByUserId BIGINT NULL;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Medicines_Active_Name' AND object_id = OBJECT_ID('dbo.Medicines'))
        EXEC sys.sp_executesql N'CREATE INDEX IX_Medicines_Active_Name ON dbo.Medicines(Active, Name);';

    -- 2. Ensure/extend dbo.Diseases
    IF OBJECT_ID('dbo.Diseases', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Diseases
        (
            DiseaseId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Diseases PRIMARY KEY,
            Name NVARCHAR(160) NOT NULL,
            IcdCode NVARCHAR(20) NULL,
            Description NVARCHAR(1000) NULL,
            Active BIT NOT NULL CONSTRAINT DF_Diseases_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Diseases_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Diseases_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Diseases_Name UNIQUE (Name)
        );
    END;

    IF COL_LENGTH('dbo.Diseases', 'Description') IS NULL
        ALTER TABLE dbo.Diseases ADD Description NVARCHAR(1000) NULL;
    IF COL_LENGTH('dbo.Diseases', 'CreatedByUserId') IS NULL
        ALTER TABLE dbo.Diseases ADD CreatedByUserId BIGINT NULL;
    IF COL_LENGTH('dbo.Diseases', 'UpdatedByUserId') IS NULL
        ALTER TABLE dbo.Diseases ADD UpdatedByUserId BIGINT NULL;
    IF COL_LENGTH('dbo.Diseases', 'UpdatedAt') IS NULL
        ALTER TABLE dbo.Diseases ADD UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Diseases_UpdatedAt DEFAULT SYSUTCDATETIME();

    -- 3. Ensure/extend dbo.Symptoms
    IF OBJECT_ID('dbo.Symptoms', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Symptoms
        (
            SymptomId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Symptoms PRIMARY KEY,
            Name NVARCHAR(160) NOT NULL,
            Description NVARCHAR(1000) NULL,
            Active BIT NOT NULL CONSTRAINT DF_Symptoms_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Symptoms_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Symptoms_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Symptoms_Name UNIQUE (Name)
        );
    END;

    IF COL_LENGTH('dbo.Symptoms', 'Description') IS NULL
        ALTER TABLE dbo.Symptoms ADD Description NVARCHAR(1000) NULL;
    IF COL_LENGTH('dbo.Symptoms', 'CreatedByUserId') IS NULL
        ALTER TABLE dbo.Symptoms ADD CreatedByUserId BIGINT NULL;
    IF COL_LENGTH('dbo.Symptoms', 'UpdatedByUserId') IS NULL
        ALTER TABLE dbo.Symptoms ADD UpdatedByUserId BIGINT NULL;
    IF COL_LENGTH('dbo.Symptoms', 'UpdatedAt') IS NULL
        ALTER TABLE dbo.Symptoms ADD UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Symptoms_UpdatedAt DEFAULT SYSUTCDATETIME();

    -- 4. New table: dbo.DosageMasters
    IF OBJECT_ID('dbo.DosageMasters', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.DosageMasters
        (
            DosageId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DosageMasters PRIMARY KEY,
            Name NVARCHAR(120) NOT NULL,
            Description NVARCHAR(500) NULL,
            DisplayOrder INT NOT NULL CONSTRAINT DF_DosageMasters_Order DEFAULT 0,
            Active BIT NOT NULL CONSTRAINT DF_DosageMasters_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_DosageMasters_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_DosageMasters_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_DosageMasters_Name UNIQUE (Name)
        );
        CREATE INDEX IX_DosageMasters_Active_Order ON dbo.DosageMasters(Active, DisplayOrder, Name);
    END;

    -- 5. New table: dbo.FrequencyMasters
    IF OBJECT_ID('dbo.FrequencyMasters', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.FrequencyMasters
        (
            FrequencyId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FrequencyMasters PRIMARY KEY,
            Name NVARCHAR(120) NOT NULL,
            Description NVARCHAR(500) NULL,
            DisplayOrder INT NOT NULL CONSTRAINT DF_FrequencyMasters_Order DEFAULT 0,
            Active BIT NOT NULL CONSTRAINT DF_FrequencyMasters_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_FrequencyMasters_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_FrequencyMasters_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_FrequencyMasters_Name UNIQUE (Name)
        );
        CREATE INDEX IX_FrequencyMasters_Active_Order ON dbo.FrequencyMasters(Active, DisplayOrder, Name);
    END;

    -- 6. New table: dbo.RouteMasters
    IF OBJECT_ID('dbo.RouteMasters', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.RouteMasters
        (
            RouteId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_RouteMasters PRIMARY KEY,
            Name NVARCHAR(120) NOT NULL,
            Description NVARCHAR(500) NULL,
            DisplayOrder INT NOT NULL CONSTRAINT DF_RouteMasters_Order DEFAULT 0,
            Active BIT NOT NULL CONSTRAINT DF_RouteMasters_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_RouteMasters_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_RouteMasters_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_RouteMasters_Name UNIQUE (Name)
        );
        CREATE INDEX IX_RouteMasters_Active_Order ON dbo.RouteMasters(Active, DisplayOrder, Name);
    END;

    -- 7. New table: dbo.FoodInstructionMasters
    IF OBJECT_ID('dbo.FoodInstructionMasters', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.FoodInstructionMasters
        (
            FoodInstructionId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_FoodInstructionMasters PRIMARY KEY,
            Name NVARCHAR(120) NOT NULL,
            Description NVARCHAR(500) NULL,
            DisplayOrder INT NOT NULL CONSTRAINT DF_FoodInstructionMasters_Order DEFAULT 0,
            Active BIT NOT NULL CONSTRAINT DF_FoodInstructionMasters_Active DEFAULT 1,
            CreatedByUserId BIGINT NULL,
            UpdatedByUserId BIGINT NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_FoodInstructionMasters_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_FoodInstructionMasters_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_FoodInstructionMasters_Name UNIQUE (Name)
        );
        CREATE INDEX IX_FoodInstructionMasters_Active_Order ON dbo.FoodInstructionMasters(Active, DisplayOrder, Name);
    END;

    -- Idempotent standard clinical reference seeds (never overwrite user edits)
    INSERT INTO dbo.DosageMasters (Name, Description, DisplayOrder)
    SELECT v.Name, v.Description, v.DisplayOrder
    FROM (VALUES
        (N'1 tablet', N'Single standard tablet', 1),
        (N'½ tablet', N'Half tablet', 2),
        (N'1 capsule', N'Single capsule', 3),
        (N'5 ml', N'One teaspoon (5 ml liquid)', 4),
        (N'10 ml', N'Two teaspoons (10 ml liquid)', 5),
        (N'2 drops', N'Two drops', 6),
        (N'As directed by doctor', N'Custom doctor-directed dosage', 7)
    ) AS v(Name, Description, DisplayOrder)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.DosageMasters d WHERE LOWER(d.Name) = LOWER(v.Name));

    INSERT INTO dbo.FrequencyMasters (Name, Description, DisplayOrder)
    SELECT v.Name, v.Description, v.DisplayOrder
    FROM (VALUES
        (N'Once daily', N'OD — 1 time per day', 1),
        (N'Twice daily', N'BD — 2 times per day', 2),
        (N'Three times daily', N'TDS — 3 times per day', 3),
        (N'Four times daily', N'QID — 4 times per day', 4),
        (N'Every 6 hours', N'Q6H', 5),
        (N'Every 8 hours', N'Q8H', 6),
        (N'Every 12 hours', N'Q12H', 7),
        (N'As needed', N'SOS / PRN', 8),
        (N'At bedtime', N'HS', 9),
        (N'Weekly', N'Once every week', 10)
    ) AS v(Name, Description, DisplayOrder)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.FrequencyMasters f WHERE LOWER(f.Name) = LOWER(v.Name));

    INSERT INTO dbo.RouteMasters (Name, Description, DisplayOrder)
    SELECT v.Name, v.Description, v.DisplayOrder
    FROM (VALUES
        (N'Oral', N'By mouth', 1),
        (N'Intravenous (IV)', N'Intravenous injection/infusion', 2),
        (N'Intramuscular (IM)', N'Intramuscular injection', 3),
        (N'Subcutaneous (SC)', N'Subcutaneous injection', 4),
        (N'Topical', N'Applied to skin', 5),
        (N'Ophthalmic', N'Eye drops/ointment', 6),
        (N'Otic', N'Ear drops', 7),
        (N'Nasal', N'Nasal drops/spray', 8),
        (N'Inhalation', N'Inhaled/nebulized', 9),
        (N'Rectal', N'Rectal administration', 10),
        (N'Other', N'Other route', 11)
    ) AS v(Name, Description, DisplayOrder)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.RouteMasters r WHERE LOWER(r.Name) = LOWER(v.Name));

    INSERT INTO dbo.FoodInstructionMasters (Name, Description, DisplayOrder)
    SELECT v.Name, v.Description, v.DisplayOrder
    FROM (VALUES
        (N'Before food', N'Take before meals', 1),
        (N'After food', N'Take after meals', 2),
        (N'With food', N'Take during meals', 3),
        (N'Empty stomach', N'Take on an empty stomach', 4),
        (N'With plenty of water', N'Take with a full glass of water', 5),
        (N'No specific instruction', N'No meal timing restriction', 6)
    ) AS v(Name, Description, DisplayOrder)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.FoodInstructionMasters fi WHERE LOWER(fi.Name) = LOWER(v.Name));

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('006', 'Complete Clinic Masters (Medicines, Diseases, Symptoms, Dosages, Frequencies, Routes, Food Instructions)');

    COMMIT TRANSACTION;
    PRINT 'Migration 006 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
