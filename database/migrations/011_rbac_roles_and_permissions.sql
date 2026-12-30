/*
  Migration 011 (PROPOSED — DO NOT APPLY AUTOMATICALLY)
  CLINIC-102: Server-Side Role-Based Access Control (RBAC)
  Database: ClinicManagement
  SQL Server 2025

  Forward-only, idempotent migration:
  - Reuses existing dbo.Users (no user table replacement or password changes).
  - Creates Roles, Permissions, RolePermissions, UserRoles, and RbacAuditLogs.
  - Seeds 5 roles: SUPER_ADMIN, DOCTOR, RECEPTIONIST, PHARMACIST, ACCOUNTANT.
  - Seeds least-privilege default permission mappings.
  - Assigns existing IsPrimaryDoctor = 1 users to DOCTOR if they have no role yet.
  - Does NOT drop any tables or delete any existing clinic data.

  Rollback instructions (run only after backup):
    DROP TABLE IF EXISTS dbo.RbacAuditLogs;
    DROP TABLE IF EXISTS dbo.UserRoles;
    DROP TABLE IF EXISTS dbo.RolePermissions;
    DROP TABLE IF EXISTS dbo.Permissions;
    DROP TABLE IF EXISTS dbo.Roles;
    DELETE FROM dbo.SchemaMigrations WHERE Version = '011';
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> 'ClinicManagement'
BEGIN
    THROW 50001, 'Migration 011 aborted: active database must be ClinicManagement.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.Users', 'U') IS NULL
    BEGIN
        THROW 50004, 'Migration 011 aborted: dbo.Users must exist first.', 1;
    END;

    IF EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Version = '011')
    BEGIN
        PRINT 'Migration 011 already applied.';
        COMMIT TRANSACTION;
        RETURN;
    END;

    -- 1. Roles
    IF OBJECT_ID('dbo.Roles', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Roles
        (
            RoleId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
            RoleCode NVARCHAR(40) NOT NULL,
            RoleName NVARCHAR(100) NOT NULL,
            Description NVARCHAR(300) NULL,
            IsSystem BIT NOT NULL CONSTRAINT DF_Roles_IsSystem DEFAULT 1,
            IsActive BIT NOT NULL CONSTRAINT DF_Roles_IsActive DEFAULT 1,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Roles_CreatedAt DEFAULT SYSUTCDATETIME(),
            UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Roles_UpdatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Roles_Code UNIQUE (RoleCode)
        );
    END;

    -- 2. Permissions
    IF OBJECT_ID('dbo.Permissions', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.Permissions
        (
            PermissionId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Permissions PRIMARY KEY,
            PermissionCode NVARCHAR(80) NOT NULL,
            Module NVARCHAR(40) NOT NULL,
            Description NVARCHAR(300) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Permissions_CreatedAt DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_Permissions_Code UNIQUE (PermissionCode)
        );
    END;

    -- 3. RolePermissions
    IF OBJECT_ID('dbo.RolePermissions', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.RolePermissions
        (
            RoleId BIGINT NOT NULL,
            PermissionId BIGINT NOT NULL,
            GrantedAt DATETIME2(3) NOT NULL CONSTRAINT DF_RolePermissions_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT PK_RolePermissions PRIMARY KEY (RoleId, PermissionId),
            CONSTRAINT FK_RolePermissions_Role FOREIGN KEY (RoleId) REFERENCES dbo.Roles(RoleId),
            CONSTRAINT FK_RolePermissions_Permission FOREIGN KEY (PermissionId) REFERENCES dbo.Permissions(PermissionId)
        );
    END;

    -- 4. UserRoles
    IF OBJECT_ID('dbo.UserRoles', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.UserRoles
        (
            UserId BIGINT NOT NULL,
            RoleId BIGINT NOT NULL,
            AssignedByUserId BIGINT NULL,
            AssignedAt DATETIME2(3) NOT NULL CONSTRAINT DF_UserRoles_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT PK_UserRoles PRIMARY KEY (UserId, RoleId),
            CONSTRAINT FK_UserRoles_User FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT FK_UserRoles_Role FOREIGN KEY (RoleId) REFERENCES dbo.Roles(RoleId),
            CONSTRAINT FK_UserRoles_AssignedBy FOREIGN KEY (AssignedByUserId) REFERENCES dbo.Users(UserId)
        );
        CREATE INDEX IX_UserRoles_Role ON dbo.UserRoles(RoleId);
    END;

    -- 5. RbacAuditLogs
    IF OBJECT_ID('dbo.RbacAuditLogs', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.RbacAuditLogs
        (
            AuditId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_RbacAuditLogs PRIMARY KEY,
            ActorUserId BIGINT NULL,
            TargetUserId BIGINT NULL,
            Action NVARCHAR(60) NOT NULL,
            Details NVARCHAR(1000) NULL,
            CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_RbacAuditLogs_At DEFAULT SYSUTCDATETIME(),
            CONSTRAINT FK_RbacAudit_Actor FOREIGN KEY (ActorUserId) REFERENCES dbo.Users(UserId),
            CONSTRAINT FK_RbacAudit_Target FOREIGN KEY (TargetUserId) REFERENCES dbo.Users(UserId)
        );
        CREATE INDEX IX_RbacAuditLogs_Target ON dbo.RbacAuditLogs(TargetUserId, CreatedAt DESC);
    END;

    -- 6. Seed Roles
    INSERT INTO dbo.Roles (RoleCode, RoleName, Description, IsSystem, IsActive)
    SELECT v.RoleCode, v.RoleName, v.Description, 1, 1
    FROM (VALUES
        ('SUPER_ADMIN', 'Super Admin', 'Full clinic administration and access management.'),
        ('DOCTOR', 'Doctor', 'Clinical consultations, vitals, diagnoses, and prescriptions.'),
        ('RECEPTIONIST', 'Receptionist', 'Patient registration, OPD queue, and basic payment collection.'),
        ('PHARMACIST', 'Pharmacist', 'Medicine inventory, purchases, batch tracking, and dispensing.'),
        ('ACCOUNTANT', 'Accountant', 'Billing, payments, refunds, voids, cash closing, and financial reports.')
    ) AS v(RoleCode, RoleName, Description)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Roles r WHERE r.RoleCode = v.RoleCode);

    -- 7. Seed Permissions
    INSERT INTO dbo.Permissions (PermissionCode, Module, Description)
    SELECT v.PermissionCode, v.Module, v.Description
    FROM (VALUES
        ('dashboard.view', 'dashboard', 'View clinic dashboard summary'),
        ('patients.view', 'patients', 'View patient directory and profiles'),
        ('patients.create', 'patients', 'Register new patients'),
        ('patients.update', 'patients', 'Update patient demographics'),
        ('patients.archive', 'patients', 'Archive or restore patient records'),
        ('opd.view', 'opd', 'View OPD visits and queue'),
        ('opd.manage', 'opd', 'Create visits, issue tokens, update queue status'),
        ('consultations.view', 'consultations', 'View consultation records'),
        ('consultations.manage', 'consultations', 'Record vitals, complaints, diagnosis, and finalize consultations'),
        ('prescriptions.view', 'prescriptions', 'View prescriptions'),
        ('prescriptions.manage', 'prescriptions', 'Create and finalize prescriptions'),
        ('masters.view', 'masters', 'View clinical master lists'),
        ('masters.manage', 'masters', 'Create and update master reference data'),
        ('inventory.view', 'inventory', 'View medicine stock and batches'),
        ('inventory.manage', 'inventory', 'Manage suppliers and confirm medicine purchases'),
        ('inventory.adjust', 'inventory', 'Record stock adjustments and write-offs'),
        ('dispensing.view', 'dispensing', 'View dispensing queue and history'),
        ('dispensing.create', 'dispensing', 'Dispense in-house medicines and deduct batch stock'),
        ('dispensing.return', 'dispensing', 'Create medicine return requests'),
        ('dispensing.return_approve', 'dispensing', 'Approve or reject medicine returns and restocks'),
        ('billing.view', 'billing', 'View invoices, receipts, ledger, and financial reports'),
        ('billing.create', 'billing', 'Create invoices'),
        ('billing.payment', 'billing', 'Record invoice payments'),
        ('billing.refund', 'billing', 'Issue full or partial refunds'),
        ('billing.void', 'billing', 'Void invoices with mandatory reason'),
        ('billing.cash_close', 'billing', 'Record cash expenses and submit daily cash closing'),
        ('reports.view', 'reports', 'View and export operational and financial reports'),
        ('settings.manage', 'settings', 'Manage clinic profile and printing settings'),
        ('users.manage', 'users', 'Create users, assign roles, manage permissions, toggle active status')
    ) AS v(PermissionCode, Module, Description)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Permissions p WHERE p.PermissionCode = v.PermissionCode);

    -- 8. Seed Default Role-Permission Mappings
    ;WITH Mapping(RoleCode, PermissionCode) AS (
        -- SUPER_ADMIN gets all permissions
        SELECT 'SUPER_ADMIN', PermissionCode FROM dbo.Permissions
        UNION ALL
        -- DOCTOR
        SELECT 'DOCTOR', p FROM (VALUES
            ('dashboard.view'), ('patients.view'), ('patients.create'), ('patients.update'),
            ('opd.view'), ('opd.manage'),
            ('consultations.view'), ('consultations.manage'),
            ('prescriptions.view'), ('prescriptions.manage'),
            ('masters.view'), ('masters.manage'),
            ('inventory.view'), ('dispensing.view'),
            ('billing.view'), ('reports.view')
        ) AS x(p)
        UNION ALL
        -- RECEPTIONIST
        SELECT 'RECEPTIONIST', p FROM (VALUES
            ('dashboard.view'), ('patients.view'), ('patients.create'), ('patients.update'),
            ('opd.view'), ('opd.manage'),
            ('billing.view'), ('billing.create'), ('billing.payment')
        ) AS x(p)
        UNION ALL
        -- PHARMACIST
        SELECT 'PHARMACIST', p FROM (VALUES
            ('dashboard.view'), ('patients.view'), ('prescriptions.view'),
            ('masters.view'),
            ('inventory.view'), ('inventory.manage'), ('inventory.adjust'),
            ('dispensing.view'), ('dispensing.create'), ('dispensing.return'),
            ('billing.view')
        ) AS x(p)
        UNION ALL
        -- ACCOUNTANT
        SELECT 'ACCOUNTANT', p FROM (VALUES
            ('dashboard.view'), ('patients.view'),
            ('billing.view'), ('billing.create'), ('billing.payment'),
            ('billing.refund'), ('billing.void'), ('billing.cash_close'),
            ('reports.view')
        ) AS x(p)
    )
    INSERT INTO dbo.RolePermissions (RoleId, PermissionId)
    SELECT r.RoleId, p.PermissionId
    FROM Mapping m
    INNER JOIN dbo.Roles r ON r.RoleCode = m.RoleCode
    INNER JOIN dbo.Permissions p ON p.PermissionCode = m.PermissionCode
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.RolePermissions rp
        WHERE rp.RoleId = r.RoleId AND rp.PermissionId = p.PermissionId
    );

    -- 9. Safely assign existing primary doctors to DOCTOR if unassigned
    INSERT INTO dbo.UserRoles (UserId, RoleId)
    SELECT u.UserId, r.RoleId
    FROM dbo.Users u
    CROSS JOIN dbo.Roles r
    WHERE u.IsPrimaryDoctor = 1
      AND r.RoleCode = 'DOCTOR'
      AND NOT EXISTS (SELECT 1 FROM dbo.UserRoles ur WHERE ur.UserId = u.UserId);

    INSERT INTO dbo.SchemaMigrations (Version, MigrationName)
    VALUES ('011', 'CLINIC-102 Server-Side RBAC Roles and Permissions');

    COMMIT TRANSACTION;
    PRINT 'Migration 011 completed successfully.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
