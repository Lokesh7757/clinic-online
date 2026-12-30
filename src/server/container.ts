import { getEnv } from "@/lib/env";
import { LocalFilesystemStorageProvider } from "@/lib/storage/file-storage";
import {
  SqlServerAuditLogRepository,
  SqlServerAuthRepository,
  SqlServerClinicRepository,
  SqlServerOnboardingRepository,
  SqlServerPatientAttachmentRepository,
  SqlServerPatientNoteRepository,
  SqlServerPatientRepository,
} from "@/server/repositories/sqlserver-repositories";
import type { ServiceDependencies } from "@/server/services/phase1-services";

let cachedDeps: ServiceDependencies | null = null;

export function getServiceDeps(): ServiceDependencies {
  if (cachedDeps) return cachedDeps;
  const e = getEnv();
  cachedDeps = {
    onboardingRepo: new SqlServerOnboardingRepository(),
    clinicRepo: new SqlServerClinicRepository(),
    authRepo: new SqlServerAuthRepository(),
    patientRepo: new SqlServerPatientRepository(),
    noteRepo: new SqlServerPatientNoteRepository(),
    attachmentRepo: new SqlServerPatientAttachmentRepository(),
    auditRepo: new SqlServerAuditLogRepository(),
    storage: new LocalFilesystemStorageProvider(e.UPLOAD_STORAGE_ROOT),
    adminAccessPolicy: e.CLINIC_ADMIN_PATIENT_ACCESS,
    uploadMaxBytes: e.UPLOAD_MAX_BYTES,
    uploadAllowPdf: e.UPLOAD_ALLOW_PDF,
  };
  return cachedDeps;
}
