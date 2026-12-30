/*
 * Phase 1 Role Seed Script (idempotent)
 */

SET NOCOUNT ON;

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Name = N'CLINIC_ADMIN')
  INSERT INTO dbo.Roles (Name, Description) VALUES (N'CLINIC_ADMIN', N'Clinic administrator managing clinic profile, staff, and local operations.');

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Name = N'DOCTOR')
  INSERT INTO dbo.Roles (Name, Description) VALUES (N'DOCTOR', N'General physician with access to their own assigned patients.');

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Name = N'RECEPTIONIST')
  INSERT INTO dbo.Roles (Name, Description) VALUES (N'RECEPTIONIST', N'Front-desk staff role reserved for future OPD/token workflows.');
GO
