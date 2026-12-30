import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import {
  assertAnyPermission,
  assertCanAssignRoles,
  assertCanModifyUserRoles,
  assertPermission,
  assertRole,
  canViewNavItem,
  hasAnyPermission,
  hasPermission,
  resolvePermissionsForRoles,
  type AuthorizedUserContext,
} from "@/lib/rbac";

function makeUser(
  overrides: Partial<AuthorizedUserContext> = {},
): AuthorizedUserContext {
  const roles = overrides.roles ?? ["RECEPTIONIST"];
  return {
    id: overrides.id ?? "10",
    email: overrides.email ?? "user@clinic.local",
    name: overrides.name ?? "Clinic Staff",
    active: overrides.active ?? true,
    roles,
    permissions: overrides.permissions ?? resolvePermissionsForRoles(roles),
  };
}

describe("RBAC permissions and guards", () => {
  it("resolves permissions across multiple assigned roles without duplicates", () => {
    const perms = resolvePermissionsForRoles(["RECEPTIONIST", "PHARMACIST"]);
    expect(perms).toContain("patients.create");
    expect(perms).toContain("dispensing.create");
    expect(perms.filter((p) => p === "billing.view")).toHaveLength(1);
  });

  it("grants SUPER_ADMIN access to all permissions", () => {
    const admin = makeUser({ id: "1", roles: ["SUPER_ADMIN"], permissions: [] });
    expect(hasPermission(admin, "users.manage")).toBe(true);
    expect(hasPermission(admin, "billing.void")).toBe(true);
    expect(hasPermission(admin, "dispensing.return_approve")).toBe(true);
    expect(() => assertPermission(admin, "settings.manage")).not.toThrow();
  });

  it("blocks deactivated users even when they hold SUPER_ADMIN", () => {
    const deactivated = makeUser({
      id: "1",
      active: false,
      roles: ["SUPER_ADMIN"],
      permissions: resolvePermissionsForRoles(["SUPER_ADMIN"]),
    });

    expect(hasPermission(deactivated, "dashboard.view")).toBe(false);
    expect(hasAnyPermission(deactivated, ["dashboard.view", "billing.view"])).toBe(false);

    try {
      assertPermission(deactivated, "dashboard.view");
      expect.fail("Expected ACCOUNT_DEACTIVATED error");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("ACCOUNT_DEACTIVATED");
      expect((error as AppError).status).toBe(403);
    }
  });

  it("returns 401 UNAUTHENTICATED when context is missing", () => {
    try {
      assertPermission(null, "billing.view");
      expect.fail("Expected UNAUTHENTICATED error");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("UNAUTHENTICATED");
      expect((error as AppError).status).toBe(401);
    }
  });

  it("returns 403 FORBIDDEN for unauthorized financial and clinical operations", () => {
    const receptionist = makeUser({ roles: ["RECEPTIONIST"] });
    const pharmacist = makeUser({ roles: ["PHARMACIST"] });
    const accountant = makeUser({ roles: ["ACCOUNTANT"] });
    const doctor = makeUser({ roles: ["DOCTOR"] });

    expect(hasPermission(receptionist, "billing.payment")).toBe(true);
    expect(hasPermission(receptionist, "billing.refund")).toBe(false);
    expect(hasPermission(receptionist, "billing.void")).toBe(false);
    expect(hasPermission(receptionist, "consultations.manage")).toBe(false);

    expect(hasPermission(pharmacist, "dispensing.create")).toBe(true);
    expect(hasPermission(pharmacist, "dispensing.return_approve")).toBe(false);
    expect(hasPermission(pharmacist, "prescriptions.manage")).toBe(false);

    expect(hasPermission(accountant, "billing.refund")).toBe(true);
    expect(hasPermission(accountant, "billing.void")).toBe(true);
    expect(hasPermission(accountant, "billing.cash_close")).toBe(true);
    expect(hasPermission(accountant, "inventory.adjust")).toBe(false);

    expect(hasPermission(doctor, "consultations.manage")).toBe(true);
    expect(hasPermission(doctor, "prescriptions.manage")).toBe(true);
    expect(hasPermission(doctor, "billing.void")).toBe(false);

    try {
      assertPermission(receptionist, "billing.void");
      expect.fail("Expected FORBIDDEN error");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("FORBIDDEN");
      expect((error as AppError).status).toBe(403);
    }
  });

  it("supports assertAnyPermission checks", () => {
    const pharmacist = makeUser({ roles: ["PHARMACIST"] });
    expect(() =>
      assertAnyPermission(pharmacist, ["billing.void", "inventory.adjust"]),
    ).not.toThrow();

    try {
      assertAnyPermission(pharmacist, ["billing.void", "users.manage"]);
      expect.fail("Expected FORBIDDEN error");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).status).toBe(403);
    }
  });

  it("prevents self-role modification and unauthorized role changes", () => {
    const admin = makeUser({ id: "1", roles: ["SUPER_ADMIN"] });
    const doctor = makeUser({ id: "2", roles: ["DOCTOR"] });

    expect(() => assertCanModifyUserRoles(admin, "2")).not.toThrow();

    try {
      assertCanModifyUserRoles(admin, "1");
      expect.fail("Expected SELF_ROLE_CHANGE_FORBIDDEN error");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("SELF_ROLE_CHANGE_FORBIDDEN");
      expect((error as AppError).status).toBe(403);
    }

    try {
      assertCanModifyUserRoles(doctor, "3");
      expect.fail("Expected FORBIDDEN error");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("FORBIDDEN");
      expect((error as AppError).status).toBe(403);
    }
  });

  it("filters sidebar navigation items including nested Suite Modules based on effective permissions", () => {
    const receptionist = makeUser({ roles: ["RECEPTIONIST"] });
    const pharmacist = makeUser({ roles: ["PHARMACIST"] });
    const admin = makeUser({ roles: ["SUPER_ADMIN"] });

    expect(canViewNavItem(receptionist, "/patients")).toBe(true);
    expect(canViewNavItem(receptionist, "/opd")).toBe(true);
    expect(canViewNavItem(receptionist, "/billing")).toBe(true);
    expect(canViewNavItem(receptionist, "/consultation")).toBe(false);
    expect(canViewNavItem(receptionist, "/inventory")).toBe(false);
    expect(canViewNavItem(receptionist, "/settings")).toBe(false);

    expect(canViewNavItem(pharmacist, "/inventory")).toBe(true);
    expect(canViewNavItem(pharmacist, "/dispensing")).toBe(true);
    expect(canViewNavItem(pharmacist, "/settings")).toBe(false);

    expect(canViewNavItem(admin, "/settings")).toBe(true);
    expect(canViewNavItem(admin, "/unknown-route")).toBe(true);

    // Nested Suite Modules filtering
    expect(canViewNavItem(receptionist, "/ipd")).toBe(true);
    expect(canViewNavItem(receptionist, "/audit")).toBe(false);
    expect(canViewNavItem(receptionist, "/settings/backups")).toBe(false);
    expect(canViewNavItem(receptionist, "/prescription-templates")).toBe(false);
    expect(canViewNavItem(pharmacist, "/audit")).toBe(false);
    expect(canViewNavItem(admin, "/audit")).toBe(true);
    expect(canViewNavItem(admin, "/settings/backups")).toBe(true);
  });

  it("enforces role checks via assertRole", () => {
    const doctor = makeUser({ id: "2", roles: ["DOCTOR"] });
    const deactivated = makeUser({ id: "3", active: false, roles: ["DOCTOR"] });

    expect(() => assertRole(doctor, "DOCTOR")).not.toThrow();
    expect(() => assertRole(doctor, ["RECEPTIONIST", "DOCTOR"])).not.toThrow();
    expect(() => assertRole(null, "DOCTOR")).toThrow(expect.objectContaining({ status: 401 }));
    expect(() => assertRole(deactivated, "DOCTOR")).toThrow(
      expect.objectContaining({ status: 403, code: "ACCOUNT_DEACTIVATED" }),
    );
    expect(() => assertRole(doctor, "SUPER_ADMIN")).toThrow(
      expect.objectContaining({ status: 403, code: "FORBIDDEN" }),
    );
  });

  it("blocks non-SUPER_ADMIN privilege escalation when assigning roles", () => {
    const superAdmin = makeUser({ id: "1", roles: ["SUPER_ADMIN"] });
    const delegatedAdmin = makeUser({
      id: "2",
      roles: ["DOCTOR"],
      permissions: [...resolvePermissionsForRoles(["DOCTOR"]), "users.manage"],
    });

    expect(() => assertCanAssignRoles(superAdmin, "3", ["SUPER_ADMIN"])).not.toThrow();
    expect(() => assertCanAssignRoles(delegatedAdmin, "3", ["RECEPTIONIST"])).not.toThrow();
    expect(() => assertCanAssignRoles(delegatedAdmin, "2", ["RECEPTIONIST"])).toThrow(
      expect.objectContaining({ status: 403, code: "SELF_ROLE_CHANGE_FORBIDDEN" }),
    );
    expect(() => assertCanAssignRoles(delegatedAdmin, "3", ["SUPER_ADMIN"])).toThrow(
      expect.objectContaining({ status: 403, code: "PRIVILEGE_ESCALATION_FORBIDDEN" }),
    );
  });
});
