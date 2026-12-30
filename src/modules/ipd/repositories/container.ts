import { getEnv } from "@/lib/env";
import { SqlServerIpdRepository } from "@/modules/ipd/repositories/sqlserver-repositories";
import type { IpdServiceDependencies } from "@/modules/ipd/services/ipd-services";
import { SqlServerPatientRepository } from "@/server/repositories/sqlserver-repositories";

let cached: IpdServiceDependencies | null = null;

export function getIpdDeps(): IpdServiceDependencies {
  if (cached) return cached;
  const e = getEnv();
  cached = {
    ipdRepo: new SqlServerIpdRepository(),
    patientRepo: new SqlServerPatientRepository(),
    adminAccessPolicy: e.CLINIC_ADMIN_PATIENT_ACCESS,
  };
  return cached;
}
