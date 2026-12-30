
/*
  Migration 001
  Core Clinic and OPD Tables
  Database: ClinicManagement
  SQL Server 2025
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    -- Migration tracking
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

    -- Prevent applying this migration twice
    IF EXISTS
    (
        SELECT 1
        FROM dbo.SchemaMigrations
        WHERE Version = '001'
    )
    BEGIN
        PRINT 'Migration 001 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Users
    CREATE TABLE dbo.Users
    (
        UserId BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Users PRIMARY KEY,

        Name NVARCHAR(120) NOT NULL,
        Email NVARCHAR(254) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,

        Active BIT NOT NULL
            CONSTRAINT DF_Users_Active DEFAULT 1,

        IsPrimaryDoctor BIT NOT NULL
            CONSTRAINT DF_Users_IsPrimaryDoctor DEFAULT 0,

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Users_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Users_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT UQ_Users_Email UNIQUE (Email)
    );

    CREATE UNIQUE INDEX UX_Users_OnePrimaryDoctor
        ON dbo.Users(IsPrimaryDoctor)
        WHERE IsPrimaryDoctor = 1;

    CREATE INDEX IX_Users_Active
        ON dbo.Users(Active);

    -- 2. Patients
    CREATE TABLE dbo.Patients
    (
        PatientId BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Patients PRIMARY KEY,

        PatientNumber NVARCHAR(32) NOT NULL,
        FirstName NVARCHAR(100) NOT NULL,
        LastName NVARCHAR(100) NULL,

        DateOfBirth DATE NULL,

        Gender NVARCHAR(10) NOT NULL
            CONSTRAINT DF_Patients_Gender DEFAULT 'UNKNOWN',

        Phone NVARCHAR(32) NULL,
        Email NVARCHAR(254) NULL,
        Address NVARCHAR(500) NULL,
        Allergies NVARCHAR(4000) NULL,
        Notes NVARCHAR(MAX) NULL,

        ArchivedAt DATETIME2(3) NULL,

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Patients_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Patients_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT UQ_Patients_PatientNumber
            UNIQUE (PatientNumber),

        CONSTRAINT CK_Patients_Gender
            CHECK (Gender IN ('FEMALE', 'MALE', 'OTHER', 'UNKNOWN')),

        CONSTRAINT CK_Patients_DateOfBirth
            CHECK (DateOfBirth IS NULL OR DateOfBirth <= CONVERT(DATE, SYSDATETIME()))
    );

    CREATE INDEX IX_Patients_Name
        ON dbo.Patients(LastName, FirstName);

    CREATE INDEX IX_Patients_Phone
        ON dbo.Patients(Phone);

    CREATE INDEX IX_Patients_CreatedAt
        ON dbo.Patients(CreatedAt DESC);

    -- 3. Clinic Settings
    CREATE TABLE dbo.ClinicSettings
    (
        ClinicSettingsId BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_ClinicSettings PRIMARY KEY,

        ClinicKey NVARCHAR(40) NOT NULL
            CONSTRAINT DF_ClinicSettings_ClinicKey DEFAULT 'primary',

        ClinicName NVARCHAR(160) NOT NULL,
        DoctorName NVARCHAR(120) NOT NULL,
        RegistrationNo NVARCHAR(80) NULL,
        Address NVARCHAR(500) NULL,
        Phone NVARCHAR(32) NULL,
        Email NVARCHAR(254) NULL,

        Timezone NVARCHAR(100) NOT NULL
            CONSTRAINT DF_ClinicSettings_Timezone DEFAULT 'Asia/Kolkata',

        Currency NVARCHAR(3) NOT NULL
            CONSTRAINT DF_ClinicSettings_Currency DEFAULT 'INR',

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_ClinicSettings_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_ClinicSettings_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT UQ_ClinicSettings_ClinicKey UNIQUE (ClinicKey),

        CONSTRAINT CK_ClinicSettings_Currency
            CHECK (Currency = 'INR')
    );

    -- 4. Daily Token Counters
    CREATE TABLE dbo.TokenCounters
    (
        DateKey DATE NOT NULL
            CONSTRAINT PK_TokenCounters PRIMARY KEY,

        LastToken INT NOT NULL
            CONSTRAINT DF_TokenCounters_LastToken DEFAULT 0,

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_TokenCounters_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_TokenCounters_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT CK_TokenCounters_LastToken
            CHECK (LastToken >= 0)
    );

    -- 5. Visits
    CREATE TABLE dbo.Visits
    (
        VisitId BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Visits PRIMARY KEY,

        PatientId BIGINT NOT NULL,

        VisitDateKey DATE NOT NULL,
        TokenNumber INT NOT NULL,

        VisitAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Visits_VisitAt DEFAULT SYSDATETIME(),

        Status NVARCHAR(30) NOT NULL
            CONSTRAINT DF_Visits_Status DEFAULT 'WAITING',

        Reason NVARCHAR(4000) NULL,

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Visits_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Visits_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT FK_Visits_Patients
            FOREIGN KEY (PatientId)
            REFERENCES dbo.Patients(PatientId),

        CONSTRAINT UQ_Visits_Date_Token
            UNIQUE (VisitDateKey, TokenNumber),

        CONSTRAINT CK_Visits_TokenNumber
            CHECK (TokenNumber >= 1),

        CONSTRAINT CK_Visits_Status
            CHECK (Status IN
            ('WAITING', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED'))
    );

    CREATE INDEX IX_Visits_Date_Status
        ON dbo.Visits(VisitDateKey, Status);

    CREATE INDEX IX_Visits_Patient_VisitAt
        ON dbo.Visits(PatientId, VisitAt DESC);

    -- 6. Consultations
    CREATE TABLE dbo.Consultations
    (
        ConsultationId BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Consultations PRIMARY KEY,

        VisitId BIGINT NOT NULL,
        PatientId BIGINT NOT NULL,

        ChiefComplaint NVARCHAR(4000) NULL,
        Examination NVARCHAR(MAX) NULL,
        Diagnosis NVARCHAR(MAX) NULL,
        Notes NVARCHAR(MAX) NULL,

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Consultations_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Consultations_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT FK_Consultations_Visits
            FOREIGN KEY (VisitId)
            REFERENCES dbo.Visits(VisitId),

        CONSTRAINT FK_Consultations_Patients
            FOREIGN KEY (PatientId)
            REFERENCES dbo.Patients(PatientId),

        CONSTRAINT UQ_Consultations_Visit
            UNIQUE (VisitId)
    );

    CREATE INDEX IX_Consultations_Patient_CreatedAt
        ON dbo.Consultations(PatientId, CreatedAt DESC);

    -- 7. Vitals
    CREATE TABLE dbo.Vitals
    (
        VitalsId BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Vitals PRIMARY KEY,

        ConsultationId BIGINT NOT NULL,

        TemperatureC DECIMAL(5,2) NULL,
        SystolicMmHg INT NULL,
        DiastolicMmHg INT NULL,
        PulseBpm INT NULL,
        RespiratoryRate INT NULL,
        OxygenSaturation INT NULL,
        HeightCm DECIMAL(6,2) NULL,
        WeightKg DECIMAL(7,2) NULL,

        CreatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Vitals_CreatedAt DEFAULT SYSDATETIME(),

        UpdatedAt DATETIME2(3) NOT NULL
            CONSTRAINT DF_Vitals_UpdatedAt DEFAULT SYSDATETIME(),

        CONSTRAINT FK_Vitals_Consultations
            FOREIGN KEY (ConsultationId)
            REFERENCES dbo.Consultations(ConsultationId),

        CONSTRAINT UQ_Vitals_Consultation
            UNIQUE (ConsultationId),

        CONSTRAINT CK_Vitals_Temperature
            CHECK (TemperatureC IS NULL OR TemperatureC BETWEEN 25 AND 45),

        CONSTRAINT CK_Vitals_Systolic
            CHECK (SystolicMmHg IS NULL OR SystolicMmHg BETWEEN 30 AND 300),

        CONSTRAINT CK_Vitals_Diastolic
            CHECK (DiastolicMmHg IS NULL OR DiastolicMmHg BETWEEN 20 AND 200),

        CONSTRAINT CK_Vitals_Pulse
            CHECK (PulseBpm IS NULL OR PulseBpm BETWEEN 0 AND 300),

        CONSTRAINT CK_Vitals_RespiratoryRate
            CHECK (RespiratoryRate IS NULL OR RespiratoryRate BETWEEN 0 AND 100),

        CONSTRAINT CK_Vitals_OxygenSaturation
            CHECK (OxygenSaturation IS NULL OR OxygenSaturation BETWEEN 0 AND 100),

        CONSTRAINT CK_Vitals_Height
            CHECK (HeightCm IS NULL OR HeightCm BETWEEN 20 AND 280),

        CONSTRAINT CK_Vitals_Weight
            CHECK (WeightKg IS NULL OR WeightKg BETWEEN 0.2 AND 500)
    );

    -- Record successful migration
    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('001', 'Core Clinic and OPD Tables');

    COMMIT TRANSACTION;

    PRINT 'Migration 001 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
