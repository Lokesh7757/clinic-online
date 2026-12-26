/*
 * Phase 2 SQL Server Indexes
 */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Medicines_Clinic_Active_Name' AND object_id = OBJECT_ID(N'dbo.Medicines'))
BEGIN
  CREATE INDEX IX_Medicines_Clinic_Active_Name
    ON dbo.Medicines (ClinicId, IsActive, MedicineName)
    INCLUDE (CompanyId, DosageForm, Strength, GenericName, LowStockThreshold);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Visits_Clinic_Date_Doctor_Status' AND object_id = OBJECT_ID(N'dbo.Visits'))
BEGIN
  CREATE INDEX IX_Visits_Clinic_Date_Doctor_Status
    ON dbo.Visits (ClinicId, BusinessDate, DoctorId, VisitStatus, TokenNumber)
    INCLUDE (PatientId, VisitType, ChiefComplaint);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Consultations_Patient_Date' AND object_id = OBJECT_ID(N'dbo.Consultations'))
BEGIN
  CREATE INDEX IX_Consultations_Patient_Date
    ON dbo.Consultations (ClinicId, PatientId, ConsultationDate DESC)
    INCLUDE (VisitId, DoctorId, Status, Diagnosis);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Prescriptions_Patient_Date' AND object_id = OBJECT_ID(N'dbo.Prescriptions'))
BEGIN
  CREATE INDEX IX_Prescriptions_Patient_Date
    ON dbo.Prescriptions (ClinicId, PatientId, PrescriptionDate DESC)
    INCLUDE (VisitId, ConsultationId, DoctorId, Status, FulfillmentType);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StockBatches_Clinic_Expiry' AND object_id = OBJECT_ID(N'dbo.StockBatches'))
BEGIN
  CREATE INDEX IX_StockBatches_Clinic_Expiry
    ON dbo.StockBatches (ClinicId, ExpiryDate, AvailableQuantity)
    INCLUDE (MedicineId, BatchNumber, SellingPrice);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StockMovements_Clinic_Created' AND object_id = OBJECT_ID(N'dbo.StockMovements'))
BEGIN
  CREATE INDEX IX_StockMovements_Clinic_Created
    ON dbo.StockMovements (ClinicId, CreatedAt DESC)
    INCLUDE (MedicineId, BatchId, MovementType, QuantityDelta);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Invoices_Clinic_Status_Created' AND object_id = OBJECT_ID(N'dbo.Invoices'))
BEGIN
  CREATE INDEX IX_Invoices_Clinic_Status_Created
    ON dbo.Invoices (ClinicId, Status, CreatedAt DESC)
    INCLUDE (PatientId, VisitId, InvoiceNumber, TotalAmount, PaidAmount, OutstandingAmount);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Payments_Clinic_Date' AND object_id = OBJECT_ID(N'dbo.Payments'))
BEGIN
  CREATE INDEX IX_Payments_Clinic_Date
    ON dbo.Payments (ClinicId, PaymentDate DESC)
    INCLUDE (InvoiceId, PatientId, Amount, PaymentMethod);
END;
GO
