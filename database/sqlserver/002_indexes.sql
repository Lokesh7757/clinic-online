/*
 * Phase 1 SQL Server Indexes
 * Optimized for clinic-scoped, doctor-isolated patient search and audit queries.
 */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Patients_Clinic_Owner_Active_Created' AND object_id = OBJECT_ID(N'dbo.Patients'))
BEGIN
  CREATE INDEX IX_Patients_Clinic_Owner_Active_Created
    ON dbo.Patients (ClinicId, OwnerDoctorId, IsActive, CreatedAt DESC)
    INCLUDE (PatientNumber, FullName, Phone, Gender, Age);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Patients_Clinic_Phone' AND object_id = OBJECT_ID(N'dbo.Patients'))
BEGIN
  CREATE INDEX IX_Patients_Clinic_Phone
    ON dbo.Patients (ClinicId, Phone)
    INCLUDE (PatientNumber, FullName, OwnerDoctorId, IsActive);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Patients_Clinic_FullName' AND object_id = OBJECT_ID(N'dbo.Patients'))
BEGIN
  CREATE INDEX IX_Patients_Clinic_FullName
    ON dbo.Patients (ClinicId, FullName)
    INCLUDE (PatientNumber, Phone, OwnerDoctorId, IsActive);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PatientNotes_Patient_Created' AND object_id = OBJECT_ID(N'dbo.PatientNotes'))
BEGIN
  CREATE INDEX IX_PatientNotes_Patient_Created
    ON dbo.PatientNotes (ClinicId, PatientId, CreatedAt DESC)
    INCLUDE (DoctorId, IsActive);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PatientAttachments_Patient_Created' AND object_id = OBJECT_ID(N'dbo.PatientAttachments'))
BEGIN
  CREATE INDEX IX_PatientAttachments_Patient_Created
    ON dbo.PatientAttachments (ClinicId, PatientId, IsArchived, CreatedAt DESC)
    INCLUDE (AttachmentType, MimeType, FileSize, UploadedBy);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AuditLogs_Clinic_Created' AND object_id = OBJECT_ID(N'dbo.AuditLogs'))
BEGIN
  CREATE INDEX IX_AuditLogs_Clinic_Created
    ON dbo.AuditLogs (ClinicId, CreatedAt DESC)
    INCLUDE (UserId, Action, EntityType, EntityId);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AuditLogs_Entity' AND object_id = OBJECT_ID(N'dbo.AuditLogs'))
BEGIN
  CREATE INDEX IX_AuditLogs_Entity
    ON dbo.AuditLogs (EntityType, EntityId, CreatedAt DESC);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Users_Clinic_Status' AND object_id = OBJECT_ID(N'dbo.Users'))
BEGIN
  CREATE INDEX IX_Users_Clinic_Status
    ON dbo.Users (ClinicId, Status)
    INCLUDE (RoleId, FullName, Email);
END;
GO
