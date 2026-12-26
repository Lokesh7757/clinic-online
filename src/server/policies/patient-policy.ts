import { AppError } from "@/lib/errors";
import type { AuthenticatedActor, ClinicAdminPatientAccess, PatientRecord } from "@/types/phase1";

export type PatientAction =
  | "view_demographics"
  | "view_clinical"
  | "update"
  | "deactivate"
  | "manage_notes"
  | "manage_attachments";

/**
 * Centralized policy-based authorization for patient data access.
 *
 * Rules:
 * 1. User must be ACTIVE.
 * 2. Cross-clinic access is ALWAYS denied regardless of role.
 * 3. A DOCTOR can only access patients where ownerDoctorId === actor.id.
 * 4. A CLINIC_ADMIN follows the configurable `adminAccessPolicy`
 *    (default: "full" within their own clinic, configurable to "read_demographics" or "none").
 * 5. RECEPTIONIST (reserved for future OPD module) can only view demographics if explicitly enabled later.
 */
export function canAccessPatient(
  actor: AuthenticatedActor,
  patient: Pick<PatientRecord, "clinicId" | "ownerDoctorId">,
  action: PatientAction,
  adminAccessPolicy: ClinicAdminPatientAccess,
): boolean {
  if (actor.status !== "ACTIVE") return false;
  if (actor.clinicId !== patient.clinicId) return false;

  if (actor.role === "DOCTOR") {
    return patient.ownerDoctorId === actor.id;
  }

  if (actor.role === "CLINIC_ADMIN") {
    if (patient.ownerDoctorId === actor.id) return true;
    if (adminAccessPolicy === "full") return true;
    if (adminAccessPolicy === "read_demographics") {
      return action === "view_demographics";
    }
    return false;
  }

  return false;
}

export function assertCanAccessPatient(
  actor: AuthenticatedActor,
  patient: Pick<PatientRecord, "clinicId" | "ownerDoctorId">,
  action: PatientAction,
  adminAccessPolicy: ClinicAdminPatientAccess,
): void {
  if (!canAccessPatient(actor, patient, action, adminAccessPolicy)) {
    throw new AppError("You do not have permission to access this patient record.", "FORBIDDEN", 403);
  }
}

/**
 * Determines whether a SQL listing query must filter strictly by OwnerDoctorId = actor.id.
 */
export function shouldScopePatientQueryToOwner(
  actor: AuthenticatedActor,
  adminAccessPolicy: ClinicAdminPatientAccess,
): boolean {
  if (actor.role === "DOCTOR") return true;
  if (actor.role === "CLINIC_ADMIN") {
    return adminAccessPolicy === "none";
  }
  return true;
}

export function canManageClinicSettings(actor: AuthenticatedActor): boolean {
  return actor.status === "ACTIVE" && actor.role === "CLINIC_ADMIN";
}

export function assertCanManageClinicSettings(actor: AuthenticatedActor): void {
  if (!canManageClinicSettings(actor)) {
    throw new AppError("Clinic administrator permission is required.", "FORBIDDEN", 403);
  }
}
