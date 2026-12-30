/*
  Central Licensing Migration 001
  Database: ClinicLicensing (SEPARATE from local ClinicManagement medical database)
  SQL Server 2025

  Stores ONLY licensing, subscription, device activation, and admin audit records.
  NEVER store patient records, medical history, diagnoses, or prescriptions here.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicLicensing'
BEGIN
    THROW 50101, 'Central Licensing Migration 001 aborted: active database must be ClinicLicensing.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.LicensingMigrations', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.LicensingMigrations
        (
            Version NVARCHAR(50) NOT NULL CONSTRAINT PK_LicensingMigrations PRIMARY KEY,
            MigrationName NVARCHAR(200) NOT NULL,
            AppliedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LicensingMigrations_AppliedAt DEFAULT SYSUTCDATETIME()
        );
    END;

    IF EXISTS (SELECT 1 FROM dbo.LicensingMigrations WHERE Version = '001')
    BEGIN
        PRINT 'Central Licensing Migration 001 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Super Admin Users (no public signup; provisioned via bootstrap script)
    CREATE TABLE dbo.AdminUsers
    (
        AdminUserId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AdminUsers PRIMARY KEY,
        Name NVARCHAR(120) NOT NULL,
        Email NVARCHAR(254) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        Role NVARCHAR(30) NOT NULL CONSTRAINT DF_AdminUsers_Role DEFAULT 'SUPER_ADMIN',
        Active BIT NOT NULL CONSTRAINT DF_AdminUsers_Active DEFAULT 1,
        FailedLoginAttempts INT NOT NULL CONSTRAINT DF_AdminUsers_FailedAttempts DEFAULT 0,
        LockedUntil DATETIME2(3) NULL,
        LastLoginAt DATETIME2(3) NULL,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_AdminUsers_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_AdminUsers_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_AdminUsers_Email UNIQUE (Email),
        CONSTRAINT CK_AdminUsers_Role CHECK (Role IN ('SUPER_ADMIN', 'SUPPORT_ADMIN')),
        CONSTRAINT CK_AdminUsers_FailedAttempts CHECK (FailedLoginAttempts >= 0)
    );

    -- 2. Subscription Plans (configurable, no hardcoded tiers)
    CREATE TABLE dbo.SubscriptionPlans
    (
        PlanId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SubscriptionPlans PRIMARY KEY,
        Name NVARCHAR(100) NOT NULL,
        DurationDays INT NOT NULL,
        PricePaise BIGINT NOT NULL CONSTRAINT DF_SubscriptionPlans_Price DEFAULT 0,
        Description NVARCHAR(500) NULL,
        MaxDevices INT NOT NULL CONSTRAINT DF_SubscriptionPlans_MaxDevices DEFAULT 1,
        IncludedModulesJson NVARCHAR(2000) NOT NULL CONSTRAINT DF_SubscriptionPlans_Modules DEFAULT '["patients","opd","consultation","prescriptions","inventory","billing","reports"]',
        Active BIT NOT NULL CONSTRAINT DF_SubscriptionPlans_Active DEFAULT 1,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_SubscriptionPlans_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_SubscriptionPlans_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_SubscriptionPlans_Name UNIQUE (Name),
        CONSTRAINT CK_SubscriptionPlans_Duration CHECK (DurationDays >= 1),
        CONSTRAINT CK_SubscriptionPlans_Price CHECK (PricePaise >= 0),
        CONSTRAINT CK_SubscriptionPlans_MaxDevices CHECK (MaxDevices >= 1)
    );

    -- 3. Clinics
    CREATE TABLE dbo.Clinics
    (
        ClinicId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Clinics PRIMARY KEY,
        ClinicCode NVARCHAR(32) NOT NULL,
        ClinicName NVARCHAR(160) NOT NULL,
        DoctorName NVARCHAR(120) NOT NULL,
        RegisteredEmail NVARCHAR(254) NOT NULL,
        Phone NVARCHAR(32) NULL,
        Address NVARCHAR(500) NULL,
        City NVARCHAR(100) NULL,
        State NVARCHAR(100) NULL,
        PinCode NVARCHAR(20) NULL,
        Timezone NVARCHAR(100) NOT NULL CONSTRAINT DF_Clinics_Timezone DEFAULT 'Asia/Kolkata',
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Clinics_Status DEFAULT 'ACTIVE',
        CreatedByAdminId BIGINT NULL,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Clinics_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Clinics_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_Clinics_Code UNIQUE (ClinicCode),
        CONSTRAINT UQ_Clinics_Email UNIQUE (RegisteredEmail),
        CONSTRAINT FK_Clinics_AdminUsers FOREIGN KEY (CreatedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId),
        CONSTRAINT CK_Clinics_Status CHECK (Status IN ('ACTIVE', 'SUSPENDED', 'ARCHIVED'))
    );

    CREATE INDEX IX_Clinics_Status_CreatedAt ON dbo.Clinics(Status, CreatedAt DESC);

    -- 4. Doctor Accounts (credential verification only; linked to one clinic)
    CREATE TABLE dbo.DoctorAccounts
    (
        DoctorAccountId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DoctorAccounts PRIMARY KEY,
        ClinicId BIGINT NOT NULL,
        Name NVARCHAR(120) NOT NULL,
        Email NVARCHAR(254) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        MustChangePassword BIT NOT NULL CONSTRAINT DF_DoctorAccounts_MustChange DEFAULT 1,
        Active BIT NOT NULL CONSTRAINT DF_DoctorAccounts_Active DEFAULT 1,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_DoctorAccounts_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_DoctorAccounts_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_DoctorAccounts_Email UNIQUE (Email),
        CONSTRAINT FK_DoctorAccounts_Clinics FOREIGN KEY (ClinicId) REFERENCES dbo.Clinics(ClinicId)
    );

    -- 5. Subscriptions
    CREATE TABLE dbo.Subscriptions
    (
        SubscriptionId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Subscriptions PRIMARY KEY,
        ClinicId BIGINT NOT NULL,
        PlanId BIGINT NOT NULL,
        StartDate DATETIME2(3) NOT NULL,
        EndDate DATETIME2(3) NOT NULL,
        MaxDevices INT NOT NULL CONSTRAINT DF_Subscriptions_MaxDevices DEFAULT 1,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Subscriptions_Status DEFAULT 'ACTIVE',
        SuspendedReason NVARCHAR(500) NULL,
        SuspendedAt DATETIME2(3) NULL,
        SuspendedByAdminId BIGINT NULL,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Subscriptions_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Subscriptions_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Subscriptions_Clinics FOREIGN KEY (ClinicId) REFERENCES dbo.Clinics(ClinicId),
        CONSTRAINT FK_Subscriptions_Plans FOREIGN KEY (PlanId) REFERENCES dbo.SubscriptionPlans(PlanId),
        CONSTRAINT FK_Subscriptions_SuspendedBy FOREIGN KEY (SuspendedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId),
        CONSTRAINT CK_Subscriptions_Dates CHECK (EndDate > StartDate),
        CONSTRAINT CK_Subscriptions_MaxDevices CHECK (MaxDevices >= 1),
        CONSTRAINT CK_Subscriptions_Status CHECK (Status IN ('SCHEDULED', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED'))
    );

    CREATE INDEX IX_Subscriptions_Clinic_Status ON dbo.Subscriptions(ClinicId, Status);
    CREATE INDEX IX_Subscriptions_EndDate ON dbo.Subscriptions(EndDate ASC);

    -- 6. Activation Keys (stores cryptographic hash ONLY — never plaintext)
    CREATE TABLE dbo.LicenseKeys
    (
        LicenseKeyId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LicenseKeys PRIMARY KEY,
        ClinicId BIGINT NOT NULL,
        SubscriptionId BIGINT NOT NULL,
        KeyHash NVARCHAR(128) NOT NULL,
        KeyPrefix NVARCHAR(16) NOT NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_LicenseKeys_Status DEFAULT 'GENERATED',
        ActivatedAt DATETIME2(3) NULL,
        RevokedAt DATETIME2(3) NULL,
        RevokedByAdminId BIGINT NULL,
        RevokedReason NVARCHAR(300) NULL,
        CreatedByAdminId BIGINT NULL,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LicenseKeys_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_LicenseKeys_KeyHash UNIQUE (KeyHash),
        CONSTRAINT FK_LicenseKeys_Clinics FOREIGN KEY (ClinicId) REFERENCES dbo.Clinics(ClinicId),
        CONSTRAINT FK_LicenseKeys_Subscriptions FOREIGN KEY (SubscriptionId) REFERENCES dbo.Subscriptions(SubscriptionId),
        CONSTRAINT FK_LicenseKeys_RevokedBy FOREIGN KEY (RevokedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId),
        CONSTRAINT FK_LicenseKeys_CreatedBy FOREIGN KEY (CreatedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId),
        CONSTRAINT CK_LicenseKeys_Status CHECK (Status IN ('GENERATED', 'ACTIVATED', 'REVOKED', 'EXPIRED'))
    );

    CREATE INDEX IX_LicenseKeys_Clinic_Status ON dbo.LicenseKeys(ClinicId, Status);

    -- 7. Device Activations
    CREATE TABLE dbo.DeviceActivations
    (
        DeviceActivationId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DeviceActivations PRIMARY KEY,
        ClinicId BIGINT NOT NULL,
        SubscriptionId BIGINT NOT NULL,
        DeviceId NVARCHAR(128) NOT NULL,
        DeviceLabel NVARCHAR(160) NULL,
        AppVersion NVARCHAR(40) NULL,
        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_DeviceActivations_Status DEFAULT 'ACTIVE',
        ActivatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_DeviceActivations_ActivatedAt DEFAULT SYSUTCDATETIME(),
        LastVerifiedAt DATETIME2(3) NOT NULL CONSTRAINT DF_DeviceActivations_LastVerified DEFAULT SYSUTCDATETIME(),
        RevokedAt DATETIME2(3) NULL,
        RevokedByAdminId BIGINT NULL,
        CONSTRAINT UQ_DeviceActivations_Clinic_Device UNIQUE (ClinicId, DeviceId),
        CONSTRAINT FK_DeviceActivations_Clinics FOREIGN KEY (ClinicId) REFERENCES dbo.Clinics(ClinicId),
        CONSTRAINT FK_DeviceActivations_Subscriptions FOREIGN KEY (SubscriptionId) REFERENCES dbo.Subscriptions(SubscriptionId),
        CONSTRAINT FK_DeviceActivations_RevokedBy FOREIGN KEY (RevokedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId),
        CONSTRAINT CK_DeviceActivations_Status CHECK (Status IN ('ACTIVE', 'REVOKED', 'RELEASED'))
    );

    CREATE INDEX IX_DeviceActivations_Clinic_Status ON dbo.DeviceActivations(ClinicId, Status);

    -- 8. License Verification History
    CREATE TABLE dbo.LicenseVerifications
    (
        VerificationId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LicenseVerifications PRIMARY KEY,
        ClinicId BIGINT NULL,
        DeviceId NVARCHAR(128) NULL,
        EventType NVARCHAR(30) NOT NULL,
        Outcome NVARCHAR(20) NOT NULL,
        ReasonCode NVARCHAR(60) NULL,
        VerifiedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LicenseVerifications_At DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_LicenseVerifications_Clinics FOREIGN KEY (ClinicId) REFERENCES dbo.Clinics(ClinicId),
        CONSTRAINT CK_LicenseVerifications_Event CHECK (EventType IN ('ACTIVATE', 'VERIFY')),
        CONSTRAINT CK_LicenseVerifications_Outcome CHECK (Outcome IN ('SUCCESS', 'DENIED'))
    );

    CREATE INDEX IX_LicenseVerifications_Clinic_At ON dbo.LicenseVerifications(ClinicId, VerifiedAt DESC);

    -- 9. Subscription Renewals
    CREATE TABLE dbo.SubscriptionRenewals
    (
        RenewalId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SubscriptionRenewals PRIMARY KEY,
        ClinicId BIGINT NOT NULL,
        SubscriptionId BIGINT NOT NULL,
        PreviousPlanId BIGINT NULL,
        NewPlanId BIGINT NOT NULL,
        PreviousStartDate DATETIME2(3) NOT NULL,
        PreviousEndDate DATETIME2(3) NOT NULL,
        NewStartDate DATETIME2(3) NOT NULL,
        NewEndDate DATETIME2(3) NOT NULL,
        Notes NVARCHAR(500) NULL,
        RenewedByAdminId BIGINT NULL,
        RenewedAt DATETIME2(3) NOT NULL CONSTRAINT DF_SubscriptionRenewals_At DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_SubscriptionRenewals_Clinics FOREIGN KEY (ClinicId) REFERENCES dbo.Clinics(ClinicId),
        CONSTRAINT FK_SubscriptionRenewals_Subscriptions FOREIGN KEY (SubscriptionId) REFERENCES dbo.Subscriptions(SubscriptionId),
        CONSTRAINT FK_SubscriptionRenewals_NewPlan FOREIGN KEY (NewPlanId) REFERENCES dbo.SubscriptionPlans(PlanId),
        CONSTRAINT FK_SubscriptionRenewals_Admin FOREIGN KEY (RenewedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId)
    );

    -- 10. Admin Audit Logs (metadata only; no passwords, hashes, or raw keys)
    CREATE TABLE dbo.AdminAuditLogs
    (
        AdminAuditLogId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AdminAuditLogs PRIMARY KEY,
        AdminUserId BIGINT NULL,
        Action NVARCHAR(60) NOT NULL,
        EntityType NVARCHAR(60) NOT NULL,
        EntityId BIGINT NULL,
        Reference NVARCHAR(160) NULL,
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_AdminAuditLogs_At DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_AdminAuditLogs_AdminUsers FOREIGN KEY (AdminUserId) REFERENCES dbo.AdminUsers(AdminUserId)
    );

    CREATE INDEX IX_AdminAuditLogs_CreatedAt ON dbo.AdminAuditLogs(CreatedAt DESC);

    -- 11. License Settings
    CREATE TABLE dbo.LicenseSettings
    (
        SettingKey NVARCHAR(80) NOT NULL CONSTRAINT PK_LicenseSettings PRIMARY KEY,
        SettingValue NVARCHAR(500) NOT NULL,
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LicenseSettings_UpdatedAt DEFAULT SYSUTCDATETIME()
    );

    INSERT INTO dbo.LicenseSettings (SettingKey, SettingValue)
    VALUES ('offline_grace_days', '7');

    INSERT INTO dbo.LicensingMigrations (Version, MigrationName)
    VALUES ('001', 'Central Licensing, Plans, Keys, Devices, and Admin Audit');

    COMMIT TRANSACTION;
    PRINT 'Central Licensing Migration 001 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
