/*
 * Phase 3 SQL Server Express Schema Migration
 * Multilingual Prescription, Translation Management, Templates, Clinic Branding
 * & Immutable Finalized Prescription Localization Snapshots.
 *
 * Target: Microsoft SQL Server 2019+ / Express
 * Depends on: 001_phase1_schema.sql, 004_phase2_schema.sql
 *
 * Conventions:
 * - All timestamps are UTC DATETIME2(3).
 * - Clinic-scoped data isolation via ClinicId FK.
 * - Soft-deactivation (IsActive BIT) preserves historical references.
 * - Finalized prescription snapshots are immutable records.
 */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
 * 1. Clinic Language Settings
 * ============================================================ */
IF OBJECT_ID(N'dbo.ClinicLanguageSettings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ClinicLanguageSettings (
    ClinicId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_ClinicLangSettings_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    LanguageCode NVARCHAR(8)      NOT NULL,
    IsEnabled    BIT              NOT NULL CONSTRAINT DF_ClinicLangSettings_IsEnabled DEFAULT 1,
    IsDefault    BIT              NOT NULL CONSTRAINT DF_ClinicLangSettings_IsDefault DEFAULT 0,
    UpdatedBy    UNIQUEIDENTIFIER NULL CONSTRAINT FK_ClinicLangSettings_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    UpdatedAt    DATETIME2(3)     NOT NULL CONSTRAINT DF_ClinicLangSettings_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_ClinicLanguageSettings PRIMARY KEY (ClinicId, LanguageCode),
    CONSTRAINT CK_ClinicLangSettings_Code CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn')),
    CONSTRAINT CK_ClinicLangSettings_DefaultEnglish CHECK (IsDefault = 0 OR LanguageCode = N'en')
  );
END;
GO

/* ============================================================
 * 2. Translation Keys, Clinic Values & Revision History
 * ============================================================ */
IF OBJECT_ID(N'dbo.TranslationKeys', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.TranslationKeys (
    Id             UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_TranslationKeys PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    KeyName        NVARCHAR(120)    NOT NULL CONSTRAINT UQ_TranslationKeys_KeyName UNIQUE,
    Category       NVARCHAR(40)     NOT NULL,
    Description    NVARCHAR(300)    NOT NULL,
    IsClinicalTerm BIT              NOT NULL CONSTRAINT DF_TranslationKeys_IsClinicalTerm DEFAULT 0,
    IsRequired     BIT              NOT NULL CONSTRAINT DF_TranslationKeys_IsRequired DEFAULT 0,
    CreatedAt      DATETIME2(3)     NOT NULL CONSTRAINT DF_TranslationKeys_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_TranslationKeys_Category CHECK (
      Category IN (
        N'prescription', N'patient', N'doctor', N'medicine', N'dosage',
        N'duration', N'meal', N'diagnosis', N'followup', N'notes', N'signature', N'print'
      )
    )
  );
END;
GO

IF OBJECT_ID(N'dbo.TranslationValues', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.TranslationValues (
    Id                 UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_TranslationValues PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TranslationValues_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    TranslationKeyId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TranslationValues_Keys FOREIGN KEY REFERENCES dbo.TranslationKeys(Id),
    LanguageCode       NVARCHAR(8)      NOT NULL,
    TranslatedText     NVARCHAR(1000)   NOT NULL,
    NeedsMedicalReview BIT              NOT NULL CONSTRAINT DF_TranslationValues_NeedsReview DEFAULT 0,
    IsActive           BIT              NOT NULL CONSTRAINT DF_TranslationValues_IsActive DEFAULT 1,
    Version            INT              NOT NULL CONSTRAINT DF_TranslationValues_Version DEFAULT 1,
    UpdatedBy          UNIQUEIDENTIFIER NULL CONSTRAINT FK_TranslationValues_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    UpdatedAt          DATETIME2(3)     NOT NULL CONSTRAINT DF_TranslationValues_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_TranslationValues_Clinic_Key_Lang UNIQUE (ClinicId, TranslationKeyId, LanguageCode),
    CONSTRAINT CK_TranslationValues_Lang CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn')),
    CONSTRAINT CK_TranslationValues_Version CHECK (Version >= 1)
  );
END;
GO

IF OBJECT_ID(N'dbo.TranslationRevisionHistory', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.TranslationRevisionHistory (
    Id                 UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_TranslationRevisionHistory PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TransRev_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    TranslationValueId UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TransRev_Values FOREIGN KEY REFERENCES dbo.TranslationValues(Id),
    TranslationKeyId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TransRev_Keys FOREIGN KEY REFERENCES dbo.TranslationKeys(Id),
    LanguageCode       NVARCHAR(8)      NOT NULL,
    PreviousText       NVARCHAR(1000)   NULL,
    NewText            NVARCHAR(1000)   NOT NULL,
    PreviousVersion    INT              NOT NULL,
    NewVersion         INT              NOT NULL,
    ChangeReason       NVARCHAR(300)    NULL,
    ChangedBy          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_TransRev_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    ChangedAt          DATETIME2(3)     NOT NULL CONSTRAINT DF_TransRev_ChangedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_TransRev_Lang CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn'))
  );
END;
GO

/* ============================================================
 * 3. Reusable Prescription Templates & Items
 * ============================================================ */
IF OBJECT_ID(N'dbo.PrescriptionTemplates', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PrescriptionTemplates (
    Id                          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PrescriptionTemplates PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId                    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxTemplates_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    TemplateName                NVARCHAR(160)    NOT NULL,
    Category                    NVARCHAR(32)     NOT NULL CONSTRAINT DF_RxTemplates_Category DEFAULT N'GENERAL',
    Description                 NVARCHAR(500)    NULL,
    LanguageCode                NVARCHAR(8)      NOT NULL CONSTRAINT DF_RxTemplates_Lang DEFAULT N'en',
    Scope                       NVARCHAR(16)     NOT NULL CONSTRAINT DF_RxTemplates_Scope DEFAULT N'DOCTOR',
    OwnerDoctorId               UNIQUEIDENTIFIER NULL CONSTRAINT FK_RxTemplates_OwnerDoctor FOREIGN KEY REFERENCES dbo.Users(Id),
    DefaultClinicalInstructions NVARCHAR(2000)   NULL,
    DefaultFollowUpInstructions NVARCHAR(500)    NULL,
    Version                     INT              NOT NULL CONSTRAINT DF_RxTemplates_Version DEFAULT 1,
    IsActive                    BIT              NOT NULL CONSTRAINT DF_RxTemplates_IsActive DEFAULT 1,
    CreatedBy                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxTemplates_CreatedBy FOREIGN KEY REFERENCES dbo.Users(Id),
    UpdatedBy                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxTemplates_UpdatedBy FOREIGN KEY REFERENCES dbo.Users(Id),
    CreatedAt                   DATETIME2(3)     NOT NULL CONSTRAINT DF_RxTemplates_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt                   DATETIME2(3)     NOT NULL CONSTRAINT DF_RxTemplates_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_RxTemplates_Lang CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn')),
    CONSTRAINT CK_RxTemplates_Scope CHECK (Scope IN (N'DOCTOR', N'CLINIC')),
    CONSTRAINT CK_RxTemplates_Category CHECK (
      Category IN (N'GENERAL', N'FEVER', N'COLD_COUGH', N'GASTRIC', N'FOLLOW_UP', N'CUSTOM')
    )
  );
END;
GO

IF OBJECT_ID(N'dbo.PrescriptionTemplateItems', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PrescriptionTemplateItems (
    Id                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PrescriptionTemplateItems PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TemplateId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxTemplateItems_Templates FOREIGN KEY REFERENCES dbo.PrescriptionTemplates(Id),
    ClinicId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxTemplateItems_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    MedicineId           UNIQUEIDENTIFIER NULL CONSTRAINT FK_RxTemplateItems_Medicines FOREIGN KEY REFERENCES dbo.Medicines(Id),
    MedicineNameSnapshot NVARCHAR(160)    NOT NULL,
    StrengthSnapshot     NVARCHAR(80)     NULL,
    DosageFormSnapshot   NVARCHAR(40)     NOT NULL,
    Dose                 NVARCHAR(80)     NOT NULL,
    Frequency            NVARCHAR(80)     NOT NULL,
    Duration             NVARCHAR(80)     NOT NULL,
    Quantity             DECIMAL(10, 2)   NOT NULL,
    MealTiming           NVARCHAR(40)     NOT NULL,
    SpecialInstructions  NVARCHAR(300)    NULL,
    SortOrder            INT              NOT NULL CONSTRAINT DF_RxTemplateItems_SortOrder DEFAULT 0,
    CONSTRAINT CK_RxTemplateItems_Qty CHECK (Quantity > 0)
  );
END;
GO

/* ============================================================
 * 4. Clinic Prescription Branding & Print Settings
 * ============================================================ */
IF OBJECT_ID(N'dbo.ClinicPrescriptionSettings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ClinicPrescriptionSettings (
    ClinicId                  UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_ClinicPrescriptionSettings PRIMARY KEY
                                               CONSTRAINT FK_ClinicRxSettings_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    ClinicDisplayName         NVARCHAR(160)    NOT NULL,
    ClinicAddress             NVARCHAR(500)    NULL,
    ClinicPhone               NVARCHAR(40)     NULL,
    ClinicEmail               NVARCHAR(160)    NULL,
    ClinicRegistrationDetails NVARCHAR(200)    NULL,
    LogoStorageKey            NVARCHAR(300)    NULL,
    LogoMimeType              NVARCHAR(64)     NULL,
    LogoWidth                 INT              NULL,
    LogoHeight                INT              NULL,
    HeaderText                NVARCHAR(500)    NULL,
    FooterText                NVARCHAR(500)    NULL,
    DoctorDisplayName         NVARCHAR(160)    NULL,
    DoctorQualifications      NVARCHAR(200)    NULL,
    DoctorRegistrationNumber  NVARCHAR(100)    NULL,
    SignatureStorageKey       NVARCHAR(300)    NULL,
    PrintConfigJson           NVARCHAR(2000)   NOT NULL,
    UpdatedBy                 UNIQUEIDENTIFIER NULL CONSTRAINT FK_ClinicRxSettings_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    UpdatedAt                 DATETIME2(3)     NOT NULL CONSTRAINT DF_ClinicRxSettings_UpdatedAt DEFAULT SYSUTCDATETIME()
  );
END;
GO

/* ============================================================
 * 5. Immutable Finalized Prescription Localization Snapshots
 * ============================================================ */
IF OBJECT_ID(N'dbo.PrescriptionLocalizationSnapshots', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.PrescriptionLocalizationSnapshots (
    Id                         UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_RxLocSnapshots PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ClinicId                   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxLocSnapshots_Clinics FOREIGN KEY REFERENCES dbo.Clinics(Id),
    PrescriptionId             UNIQUEIDENTIFIER NOT NULL CONSTRAINT UQ_RxLocSnapshots_PrescriptionId UNIQUE
                                                CONSTRAINT FK_RxLocSnapshots_Prescriptions FOREIGN KEY REFERENCES dbo.Prescriptions(Id),
    LanguageCode               NVARCHAR(8)      NOT NULL,
    TranslationsJson           NVARCHAR(MAX)    NOT NULL,
    PatientSnapshotJson        NVARCHAR(MAX)    NOT NULL,
    DoctorSnapshotJson         NVARCHAR(MAX)    NOT NULL,
    ClinicBrandingSnapshotJson NVARCHAR(MAX)    NOT NULL,
    ClinicalSnapshotJson       NVARCHAR(MAX)    NOT NULL,
    TemplateId                 UNIQUEIDENTIFIER NULL CONSTRAINT FK_RxLocSnapshots_Templates FOREIGN KEY REFERENCES dbo.PrescriptionTemplates(Id),
    TemplateVersion            INT              NULL,
    MissingTranslationKeysJson NVARCHAR(MAX)    NOT NULL,
    SnapshotCreatedAt          DATETIME2(3)     NOT NULL CONSTRAINT DF_RxLocSnapshots_CreatedAt DEFAULT SYSUTCDATETIME(),
    CreatedBy                  UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_RxLocSnapshots_Users FOREIGN KEY REFERENCES dbo.Users(Id),
    CONSTRAINT CK_RxLocSnapshots_Lang CHECK (LanguageCode IN (N'en', N'hi', N'mr', N'kn'))
  );
END;
GO

/* ============================================================
 * 6. Performance Indexes
 * ============================================================ */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_TranslationValues_Clinic_Lang' AND object_id = OBJECT_ID(N'dbo.TranslationValues'))
  CREATE INDEX IX_TranslationValues_Clinic_Lang ON dbo.TranslationValues (ClinicId, LanguageCode, IsActive);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_TranslationRevisionHistory_Clinic_Key' AND object_id = OBJECT_ID(N'dbo.TranslationRevisionHistory'))
  CREATE INDEX IX_TranslationRevisionHistory_Clinic_Key ON dbo.TranslationRevisionHistory (ClinicId, TranslationKeyId, ChangedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RxTemplates_Clinic_Active' AND object_id = OBJECT_ID(N'dbo.PrescriptionTemplates'))
  CREATE INDEX IX_RxTemplates_Clinic_Active ON dbo.PrescriptionTemplates (ClinicId, IsActive, Scope, OwnerDoctorId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RxTemplateItems_Template' AND object_id = OBJECT_ID(N'dbo.PrescriptionTemplateItems'))
  CREATE INDEX IX_RxTemplateItems_Template ON dbo.PrescriptionTemplateItems (TemplateId, SortOrder);
GO
