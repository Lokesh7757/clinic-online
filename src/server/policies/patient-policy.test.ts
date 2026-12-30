import { describe, expect, it } from "vitest";
import {
  assertCanAccessPatient,
  canAccessPatient,
  canManageClinicSettings,
  shouldScopePatientQueryToOwner,
} from "@/server/policies/patient-policy";
import type { AuthenticatedActor } from "@/types/phase1";

const doctorA: AuthenticatedActor = {
  id: "doc-a",
  clinicId: "clinic-1",
  role: "DOCTOR",
  status: "ACTIVE",
  email: "a@clinic1.in",
  fullName: "Dr. A",
};

const doctorB: AuthenticatedActor = {
  id: "doc-b",
  clinicId: "clinic-1",
  role: "DOCTOR",
  status: "ACTIVE",
  email: "b@clinic1.in",
  fullName: "Dr. B",
};

const clinicAdmin: AuthenticatedActor = {
  id: "admin-1",
  clinicId: "clinic-1",
  role: "CLINIC_ADMIN",
  status: "ACTIVE",
  email: "admin@clinic1.in",
  fullName: "Admin",
};

const otherClinicAdmin: AuthenticatedActor = {
  id: "admin-2",
  clinicId: "clinic-2",
  role: "CLINIC_ADMIN",
  status: "ACTIVE",
  email: "admin@clinic2.in",
  fullName: "Other Admin",
};

const patientOfA = { clinicId: "clinic-1", ownerDoctorId: "doc-a" };

describe("Doctor-wise & cross-clinic patient authorization policy", () => {
  it("allows Doctor A to access their own patient", () => {
    expect(canAccessPatient(doctorA, patientOfA, "view_clinical", "full")).toBe(true);
    expect(canAccessPatient(doctorA, patientOfA, "manage_notes", "full")).toBe(true);
    expect(canAccessPatient(doctorA, patientOfA, "manage_attachments", "full")).toBe(true);
  });

  it("denies Doctor B access to Doctor A's patient even under full admin policy", () => {
    expect(canAccessPatient(doctorB, patientOfA, "view_demographics", "full")).toBe(false);
    expect(canAccessPatient(doctorB, patientOfA, "view_clinical", "full")).toBe(false);
    expect(canAccessPatient(doctorB, patientOfA, "manage_attachments", "full")).toBe(false);
    expect(() => assertCanAccessPatient(doctorB, patientOfA, "update", "full")).toThrow();
  });

  it("always denies cross-clinic access regardless of role", () => {
    expect(canAccessPatient(otherClinicAdmin, patientOfA, "view_demographics", "full")).toBe(false);
    expect(canAccessPatient(otherClinicAdmin, patientOfA, "view_clinical", "full")).toBe(false);
  });

  it("respects configurable Clinic Admin policy", () => {
    expect(canAccessPatient(clinicAdmin, patientOfA, "manage_notes", "full")).toBe(true);
    expect(canAccessPatient(clinicAdmin, patientOfA, "view_demographics", "read_demographics")).toBe(true);
    expect(canAccessPatient(clinicAdmin, patientOfA, "view_clinical", "read_demographics")).toBe(false);
    expect(canAccessPatient(clinicAdmin, patientOfA, "view_demographics", "none")).toBe(false);
  });

  it("scopes SQL queries to owner for doctors and when admin policy is none", () => {
    expect(shouldScopePatientQueryToOwner(doctorA, "full")).toBe(true);
    expect(shouldScopePatientQueryToOwner(clinicAdmin, "full")).toBe(false);
    expect(shouldScopePatientQueryToOwner(clinicAdmin, "none")).toBe(true);
  });

  it("denies inactive users and restricts clinic settings to active Clinic Admins", () => {
    const disabledDoctor: AuthenticatedActor = { ...doctorA, status: "DISABLED" };
    expect(canAccessPatient(disabledDoctor, patientOfA, "view_demographics", "full")).toBe(false);
    expect(canManageClinicSettings(clinicAdmin)).toBe(true);
    expect(canManageClinicSettings(doctorA)).toBe(false);
  });
});
