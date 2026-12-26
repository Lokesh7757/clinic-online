import { getEnv } from "@/lib/env";
import {
  SqlServerAuditLogRepository,
  SqlServerPatientRepository,
} from "@/server/repositories/sqlserver-repositories";
import {
  SqlServerBillingRepository,
  SqlServerConsultationRepository,
  SqlServerInventoryRepository,
  SqlServerMasterRepository,
  SqlServerOpdRepository,
  SqlServerPrescriptionRepository,
} from "@/server/repositories/sqlserver-phase2-repositories";
import type { Phase2Dependencies } from "@/server/services/phase2-services";

let cached: Phase2Dependencies | null = null;

export function getPhase2Deps(): Phase2Dependencies {
  if (cached) return cached;
  const e = getEnv();
  cached = {
    masterRepo: new SqlServerMasterRepository(),
    opdRepo: new SqlServerOpdRepository(),
    consultationRepo: new SqlServerConsultationRepository(),
    prescriptionRepo: new SqlServerPrescriptionRepository(),
    inventoryRepo: new SqlServerInventoryRepository(),
    billingRepo: new SqlServerBillingRepository(),
    patientRepo: new SqlServerPatientRepository(),
    auditRepo: new SqlServerAuditLogRepository(),
    adminAccessPolicy: e.CLINIC_ADMIN_PATIENT_ACCESS,
    clinicTimeZone: e.CLINIC_TIMEZONE,
  };
  return cached;
}
