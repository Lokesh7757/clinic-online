/*
 * Phase 1 SQL Server Express Schema
 * Target: Microsoft SQL Server 2019+ / Express
 * All timestamps are stored in UTC (DATETIME2(3)).
 * Soft-deactivation is used where historical references must be preserved.
 * Financial columns (future modules) should use DECIMAL(18, 2) or BIGINT paise.
 */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
 * 1. Roles
 * ============================================================ */
IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Roles (
    Id          INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
    Name        NVARCHAR(40)       NOT NULL CONSTRAINT UQ_Roles_Name UNIQUE,
    Description NVARCHAR(255)      NOT NULL,
    CreatedAt   DATETIME2(3)       NOT NULL CONSTRAINT DF_Roles_CreatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 2. Clinics
 * ============================================================ */
IF OBJECT_ID(N'dbo.Clinics', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Clinics (
    Id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Clinics PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicName  NVARCHAR(160)    NOT NULL,
    ClinicCode  NVARCHAR(32)     NOT NULL CONSTRAINT UQ_Clinics_ClinicCode UNIQUE,
    Address     NVARCHAR(500)    NOT NULL,
    City        NVARCHAR(100)    NOT NULL,
    State       NVARCHAR(100)    NOT NULL,
    Country     NVARCHAR(100)    NOT NULL CONSTRAINT DF_Clinics_Country DEFAULT N'India',
    Pincode     NVARCHAR(12)     NOT NULL,
    Phone       NVARCHAR(20)     NOT NULL,
    Email       NVARCHAR(254)    NOT NULL CONSTRAINT UQ_Clinics_Email UNIQUE,
    LogoPath    NVARCHAR(500)    NULL,
    Status      NVARCHAR(24)     NOT NULL CONSTRAINT DF_Clinics_Status DEFAULT N'PENDING',
    CreatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Clinics_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt   DATETIME2(3)     NOT NULL CONSTRAINT DF_Clinics_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Clinics_Status CHECK (Status IN (N'PENDING', N'APPROVED', N'ACTIVE', N'SUSPENDED', N'REJECTED'))
  );
END;
GO

/* ============================================================
 * 3. Users
 * ============================================================ */
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Users (
    Id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Users PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Users_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    RoleId         INT              NOT NULL CONSTRAINT FK_Users_Roles FOREIGN KEY REFERENCES dbo.Roles(Id),
    FullName       NVARCHAR(120)    NOT NULL,
    Email          NVARCHAR(254)    NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
    Phone          NVARCHAR(20)     NOT NULL,
    PasswordHash   NVARCHAR(255)    NOT NULL,
    Status         NVARCHAR(24)     NOT NULL CONSTRAINT DF_Users_Status DEFAULT N'PENDING',
    LastLoginAt    DATETIME2(3)     NULL,
    FailedAttempts INT              NOT NULL CONSTRAINT DF_Users_FailedAttempts DEFAULT 0,
    LockedUntil    DATETIME2(3)     NULL,
    CreatedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_Users_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Users_Status CHECK (Status IN (N'PENDING', N'ACTIVE', N'DISABLED', N'LOCKED'))
  );
END;
GO

/* ============================================================
 * 4. PasswordResetTokens (hash-only storage)
 * ============================================================ */
IF OBJECT_ID(N'dbo.PasswordResetTokens', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PasswordResetTokens (
    Id         UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PasswordResetTokens PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    UserId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PasswordResetTokens_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    TokenHash  CHAR(64)         NOT NULL CONSTRAINT UQ_PasswordResetTokens_TokenHash UNIQUE,
    ExpiresAt  DATETIME2(3)     NOT NULL,
    UsedAt     DATETIME2(3)     NULL,
    CreatedAt  DATETIME2(3)     NOT NULL CONSTRAINT DF_PasswordResetTokens_CreatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 5. PatientNumberCounters (clinic-scoped transactional sequence)
 * ============================================================ */
IF OBJECT_ID(N'dbo.PatientNumberCounters', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PatientNumberCounters (
    ClinicId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PatientNumberCounters PRIMARY KEY
                                CONSTRAINT FK_PatientNumberCounters_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    LastNumber INT              NOT NULL CONSTRAINT DF_PatientNumberCounters_LastNumber DEFAULT 0,
    UpdatedAt  DATETIME2(3)     NOT NULL CONSTRAINT DF_PatientNumberCounters_UpdatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 6. Patients
 * ============================================================ */
IF OBJECT_ID(N'dbo.Patients', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Patients (
    Id                    UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Patients PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId              UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Patients_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PatientNumber         NVARCHAR(32)     NOT NULL,
    OwnerDoctorId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Patients_OwnerDoctor FOREIGN KEY REFERENCES dbo.Users(Id),
    FullName              NVARCHAR(160)    NOT NULL,
    Gender                NVARCHAR(20)     NOT NULL,
    DateOfBirth           DATE             NULL,
    Age                   SMALLINT         NULL,
    Phone                 NVARCHAR(20)     NOT NULL,
    AlternatePhone        NVARCHAR(20)     NULL,
    Address               NVARCHAR(500)    NULL,
    City                  NVARCHAR(100)    NULL,
    State                 NVARCHAR(100)    NULL,
    Pincode               NVARCHAR(12)     NULL,
    BloodGroup            NVARCHAR(10)     NULL,
    EmergencyContact      NVARCHAR(160)    NULL,
    GeneralMedicalHistory NVARCHAR(MAX)    NULL,
    AdditionalRemarks     NVARCHAR(2000)   NULL,
    IsActive              BIT              NOT NULL CONSTRAINT DF_Patients_IsActive DEFAULT 1,
    CreatedBy             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Patients_CreatedBy FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt             DATETIME2(3)     NOT NULL CONSTRAINT DF_Patients_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt             DATETIME2(3)     NOT NULL CONSTRAINT DF_Patients_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_Patients_Clinic_Number UNIQUE (ClinicId, PatientNumber),
    CONSTRAINT CK_Patients_Gender CHECK (Gender IN (N'MALE', N'FEMALE', N'OTHER', N'UNKNOWN')),
    CONSTRAINT CK_Patients_Age CHECK (Age IS NULL OR (Age >= 0 AND Age <= 130)),
    CONSTRAINT CK_Patients_BloodGroup CHECK (
      BloodGroup IS NULL OR BloodGroup IN (N'A+', N'A-', N'B+', N'B-', N'AB+', N'AB-', N'O+', N'O-', N'UNKNOWN')
    )
  );
END;
GO

/* ============================================================
 * 7. PatientNotes & Amendment History
 * ============================================================ */
IF OBJECT_ID(N'dbo.PatientNotes', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PatientNotes (
    Id        UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PatientNotes PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    PatientId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNotes_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    ClinicId  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNotes_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    DoctorId  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNotes_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    Note      NVARCHAR(MAX)    NOT NULL,
    IsActive  BIT              NOT NULL CONSTRAINT DF_PatientNotes_IsActive DEFAULT 1,
    CreatedAt DATETIME2(3)     NOT NULL CONSTRAINT DF_PatientNotes_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt DATETIME2(3)     NOT NULL CONSTRAINT DF_PatientNotes_UpdatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

IF OBJECT_ID(N'dbo.PatientNoteRevisions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PatientNoteRevisions (
    Id           UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PatientNoteRevisions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    NoteId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNoteRevisions_Notes FOREIGN KEY REFERENCES dbo.PatientNotes(Id),
    PatientId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNoteRevisions_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    ClinicId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNoteRevisions_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    EditedBy     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientNoteRevisions_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    PreviousNote NVARCHAR(MAX)    NOT NULL,
    EditedAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_PatientNoteRevisions_EditedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 8. PatientAttachments (metadata only; binaries in local storage)
 * ============================================================ */
IF OBJECT_ID(N'dbo.PatientAttachments', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PatientAttachments (
    Id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PatientAttachments PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    PatientId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientAttachments_Patients FOREIGN KEY REFERENCES dbo.Patients(Id),
    ClinicId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientAttachments_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    UploadedBy       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_PatientAttachments_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    FileName         NVARCHAR(255)    NOT NULL,
    OriginalFileName NVARCHAR(255)    NOT NULL,
    StoragePath      NVARCHAR(500)    NOT NULL,
    MimeType         NVARCHAR(100)    NOT NULL,
    FileSize         BIGINT           NOT NULL,
    FileHash         CHAR(64)         NOT NULL,
    AttachmentType   NVARCHAR(40)     NOT NULL CONSTRAINT DF_PatientAttachments_Type DEFAULT N'PRESCRIPTION_IMAGE',
    IsArchived       BIT              NOT NULL CONSTRAINT DF_PatientAttachments_Archived DEFAULT 0,
    ArchivedAt       DATETIME2(3)     NULL,
    CreatedAt        DATETIME2(3)     NOT NULL CONSTRAINT DF_PatientAttachments_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_PatientAttachments_FileSize CHECK (FileSize > 0 AND FileSize <= 10485760),
    CONSTRAINT CK_PatientAttachments_Type CHECK (AttachmentType IN (N'PRESCRIPTION_IMAGE', N'LAB_REPORT', N'OTHER'))
  );
END;
GO

/* ============================================================
 * 9. AuditLogs (append-only from application role)
 * ============================================================ */
IF OBJECT_ID(N'dbo.AuditLogs', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.AuditLogs (
    Id          BIGINT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_AuditLogs PRIMARY KEY,
    ClinicId    UNIQUEIDENTIFIER      NULL CONSTRAINT FK_AuditLogs_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    UserId      UNIQUEIDENTIFIER      NULL CONSTRAINT FK_AuditLogs_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    Action      NVARCHAR(64)          NOT NULL,
    EntityType  NVARCHAR(80)          NOT NULL,
    EntityId    NVARCHAR(100)         NULL,
    Description NVARCHAR(500)         NOT NULL,
    IpAddress   NVARCHAR(64)          NULL,
    CreatedAt   DATETIME2(3)          NOT NULL CONSTRAINT DF_AuditLogs_CreatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 10. LocalDeviceRegistration & LocalLicenseCache
 * ============================================================ */
IF OBJECT_ID(N'dbo.LocalDeviceRegistration', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.LocalDeviceRegistration (
    Id               UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_LocalDeviceRegistration PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId         UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_LocalDeviceRegistration_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    DeviceIdentifier NVARCHAR(128)    NOT NULL,
    DeviceName       NVARCHAR(160)    NOT NULL,
    RegisteredAt     DATETIME2(3)     NOT NULL CONSTRAINT DF_LocalDeviceRegistration_RegisteredAt DEFAULT SYSUTCDATETIME(),
    LastVerifiedAt   DATETIME2(3)     NULL,
    Status           NVARCHAR(24)     NOT NULL CONSTRAINT DF_LocalDeviceRegistration_Status DEFAULT N'ACTIVE',
    CONSTRAINT UQ_LocalDeviceRegistration_Clinic_Device UNIQUE (ClinicId, DeviceIdentifier),
    CONSTRAINT CK_LocalDeviceRegistration_Status CHECK (Status IN (N'ACTIVE', N'REVOKED', N'REPLACED'))
  );
END;
GO

IF OBJECT_ID(N'dbo.LocalLicenseCache', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.LocalLicenseCache (
    Id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_LocalLicenseCache PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_LocalLicenseCache_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    LicenseId            NVARCHAR(100)    NOT NULL CONSTRAINT UQ_LocalLicenseCache_LicenseId UNIQUE,
    SignedLicensePayload NVARCHAR(MAX)    NOT NULL,
    ActivatedAt          DATETIME2(3)     NOT NULL,
    ExpiresAt            DATETIME2(3)     NOT NULL,
    LastVerifiedAt       DATETIME2(3)     NOT NULL,
    LastSeenUtc          DATETIME2(3)     NOT NULL CONSTRAINT DF_LocalLicenseCache_LastSeenUtc DEFAULT SYSUTCDATETIME(),
    Status               NVARCHAR(24)     NOT NULL,
    CONSTRAINT CK_LocalLicenseCache_Status CHECK (Status IN (N'PENDING', N'ACTIVE', N'EXPIRED', N'SUSPENDED', N'REVOKED'))
  );
END;
GO
