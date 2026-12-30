import { AppError } from "@/lib/errors";

export const ROLE_CODES = [
  "SUPER_ADMIN",
  "DOCTOR",
  "RECEPTIONIST",
  "PHARMACIST",
  "ACCOUNTANT",
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export const PERMISSIONS = [
  "dashboard.view",
  "patients.view",
  "patients.create",
  "patients.update",
  "patients.archive",
  "opd.view",
  "opd.manage",
  "consultations.view",
  "consultations.manage",
  "prescriptions.view",
  "prescriptions.manage",
  "masters.view",
  "masters.manage",
  "inventory.view",
  "inventory.manage",
  "inventory.adjust",
  "dispensing.view",
  "dispensing.create",
  "dispensing.return",
  "dispensing.return_approve",
  "billing.view",
  "billing.create",
  "billing.payment",
  "billing.refund",
  "billing.void",
  "billing.cash_close",
  "reports.view",
  "settings.manage",
  "users.manage",
] as const;

export type PermissionCode = (typeof PERMISSIONS)[number];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleCode, readonly PermissionCode[]> = {
  SUPER_ADMIN: PERMISSIONS,
  DOCTOR: [
    "dashboard.view",
    "patients.view",
    "patients.create",
    "patients.update",
    "opd.view",
    "opd.manage",
    "consultations.view",
    "consultations.manage",
    "prescriptions.view",
    "prescriptions.manage",
    "masters.view",
    "masters.manage",
    "inventory.view",
    "dispensing.view",
    "billing.view",
    "reports.view",
  ],
  RECEPTIONIST: [
    "dashboard.view",
    "patients.view",
    "patients.create",
    "patients.update",
    "opd.view",
    "opd.manage",
    "billing.view",
    "billing.create",
    "billing.payment",
  ],
  PHARMACIST: [
    "dashboard.view",
    "patients.view",
    "prescriptions.view",
    "masters.view",
    "inventory.view",
    "inventory.manage",
    "inventory.adjust",
    "dispensing.view",
    "dispensing.create",
    "dispensing.return",
    "billing.view",
  ],
  ACCOUNTANT: [
    "dashboard.view",
    "patients.view",
    "billing.view",
    "billing.create",
    "billing.payment",
    "billing.refund",
    "billing.void",
    "billing.cash_close",
    "reports.view",
  ],
};

export interface AuthorizedUserContext {
  id: string;
  email?: string | null;
  name?: string | null;
  active: boolean;
  roles: RoleCode[];
  permissions: PermissionCode[];
}

export function resolvePermissionsForRoles(roles: RoleCode[]): PermissionCode[] {
  const set = new Set<PermissionCode>();
  for (const role of roles) {
    const perms = DEFAULT_ROLE_PERMISSIONS[role];
    if (!perms) continue;
    for (const p of perms) set.add(p);
  }
  return Array.from(set);
}

export function hasPermission(
  context: Pick<AuthorizedUserContext, "active" | "roles" | "permissions">,
  required: PermissionCode,
): boolean {
  if (!context.active) return false;
  if (context.roles.includes("SUPER_ADMIN")) return true;
  return context.permissions.includes(required);
}

export function hasAnyPermission(
  context: Pick<AuthorizedUserContext, "active" | "roles" | "permissions">,
  required: readonly PermissionCode[],
): boolean {
  if (!context.active) return false;
  if (context.roles.includes("SUPER_ADMIN")) return true;
  return required.some((p) => context.permissions.includes(p));
}

export function assertPermission(
  context: AuthorizedUserContext | null | undefined,
  required: PermissionCode,
): AuthorizedUserContext {
  if (!context?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  if (!context.active) {
    throw new AppError("Your account has been deactivated.", "ACCOUNT_DEACTIVATED", 403);
  }
  if (!hasPermission(context, required)) {
    throw new AppError(
      "You do not have permission to perform this action.",
      "FORBIDDEN",
      403,
    );
  }
  return context;
}

export function assertAnyPermission(
  context: AuthorizedUserContext | null | undefined,
  required: readonly PermissionCode[],
): AuthorizedUserContext {
  if (!context?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  if (!context.active) {
    throw new AppError("Your account has been deactivated.", "ACCOUNT_DEACTIVATED", 403);
  }
  if (!hasAnyPermission(context, required)) {
    throw new AppError(
      "You do not have permission to perform this action.",
      "FORBIDDEN",
      403,
    );
  }
  return context;
}

/**
 * Enforces that the authenticated active user holds at least one of the required roles.
 */
export function assertRole(
  context: AuthorizedUserContext | null | undefined,
  allowedRoles: RoleCode | readonly RoleCode[],
): AuthorizedUserContext {
  if (!context?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  if (!context.active) {
    throw new AppError("Your account has been deactivated.", "ACCOUNT_DEACTIVATED", 403);
  }
  const allowed = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (!allowed.some((role) => context.roles.includes(role))) {
    throw new AppError(
      "You do not have the required role to perform this action.",
      "FORBIDDEN",
      403,
    );
  }
  return context;
}

/**
 * Prevents self-role modification / privilege escalation.
 */
export function assertCanModifyUserRoles(
  actor: AuthorizedUserContext,
  targetUserId: string,
): void {
  assertPermission(actor, "users.manage");
  if (actor.id === targetUserId) {
    throw new AppError(
      "Users cannot modify their own roles or permissions.",
      "SELF_ROLE_CHANGE_FORBIDDEN",
      403,
    );
  }
}

/**
 * Prevents self-role modification and blocks non-SUPER_ADMIN actors from granting SUPER_ADMIN.
 */
export function assertCanAssignRoles(
  actor: AuthorizedUserContext,
  targetUserId: string,
  nextRoles: readonly RoleCode[],
): void {
  assertCanModifyUserRoles(actor, targetUserId);
  if (nextRoles.includes("SUPER_ADMIN") && !actor.roles.includes("SUPER_ADMIN")) {
    throw new AppError(
      "Only a Super Admin can assign the SUPER_ADMIN role.",
      "PRIVILEGE_ESCALATION_FORBIDDEN",
      403,
    );
  }
}

export const NAV_PERMISSION_MAP: Record<string, PermissionCode> = {
  "/dashboard": "dashboard.view",
  "/patients": "patients.view",
  "/opd": "opd.view",
  "/consultation": "consultations.view",
  "/prescriptions": "prescriptions.view",
  "/masters": "masters.view",
  "/inventory": "inventory.view",
  "/dispensing": "dispensing.view",
  "/billing": "billing.view",
  "/reports": "reports.view",
  "/settings": "settings.manage",
  "/ipd": "opd.view",
  "/prescription-templates": "prescriptions.view",
  "/settings/languages": "settings.manage",
  "/settings/prescription": "settings.manage",
  "/license": "settings.manage",
  "/audit": "users.manage",
  "/settings/backups": "settings.manage",
};

export function canViewNavItem(
  context: Pick<AuthorizedUserContext, "active" | "roles" | "permissions">,
  href: string,
): boolean {
  const required = NAV_PERMISSION_MAP[href];
  if (!required) return true;
  return hasPermission(context, required);
}
