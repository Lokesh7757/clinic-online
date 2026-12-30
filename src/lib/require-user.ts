import sql from "mssql/msnodesqlv8";
import { auth } from "@/auth";
import { AppError } from "@/lib/errors";
import {
  assertAnyPermission,
  assertPermission,
  assertRole,
  resolvePermissionsForRoles,
  type AuthorizedUserContext,
  type PermissionCode,
  type RoleCode,
} from "@/lib/rbac";
import { connectSQLServer } from "@/lib/sqlserver";
import type { AuthenticatedActor, UserRole } from "@/types/phase1";

export type AuthorizedActor = AuthenticatedActor & {
  name: string | null;
  roles: RoleCode[];
  permissions: PermissionCode[];
  active: boolean;
};

/**
 * Loads live Active status, assigned roles, and effective permissions from SQL Server.
 * Never trusts browser-supplied or stale JWT role claims.
 */
export async function getAuthorizedUserContext(
  userId: string,
  fallback?: { email?: string | null; name?: string | null },
): Promise<AuthorizedUserContext> {
  const pool = await connectSQLServer();

  const userRes = await pool
    .request()
    .input("userId", sql.BigInt, userId)
    .query<{
      UserId: string;
      Name: string;
      Email: string;
      Active: boolean;
      IsPrimaryDoctor: boolean;
    }>(`
      SELECT TOP (1)
        CONVERT(NVARCHAR(32), UserId) AS UserId,
        Name,
        Email,
        Active,
        IsPrimaryDoctor
      FROM dbo.Users
      WHERE UserId = @userId;
    `);

  const user = userRes.recordset[0];
  if (!user) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  if (!user.Active) {
    throw new AppError("Your account has been deactivated.", "ACCOUNT_DEACTIVATED", 403);
  }

  try {
    const rolesRes = await pool
      .request()
      .input("userId", sql.BigInt, userId)
      .query<{ RoleCode: RoleCode }>(`
        SELECT r.RoleCode
        FROM dbo.UserRoles ur
        INNER JOIN dbo.Roles r ON r.RoleId = ur.RoleId
        WHERE ur.UserId = @userId AND r.IsActive = 1;
      `);

    const roles = rolesRes.recordset.map((r) => r.RoleCode);

    const permsRes = await pool
      .request()
      .input("userId", sql.BigInt, userId)
      .query<{ PermissionCode: PermissionCode }>(`
        SELECT DISTINCT p.PermissionCode
        FROM dbo.UserRoles ur
        INNER JOIN dbo.Roles r ON r.RoleId = ur.RoleId
        INNER JOIN dbo.RolePermissions rp ON rp.RoleId = r.RoleId
        INNER JOIN dbo.Permissions p ON p.PermissionId = rp.PermissionId
        WHERE ur.UserId = @userId AND r.IsActive = 1;
      `);

    const permissions = permsRes.recordset.map((p) => p.PermissionCode);

    return {
      id: String(user.UserId),
      email: user.Email ?? fallback?.email ?? null,
      name: user.Name ?? fallback?.name ?? null,
      active: Boolean(user.Active),
      roles,
      permissions,
    };
  } catch (error: unknown) {
    // Only fall back when Migration 011 RBAC tables do not exist yet (SQL Error 208).
    const sqlErr = error as { number?: number };
    if (sqlErr?.number === 208) {
      console.warn("[RBAC] Migration 011 tables not found (SQL 208); applying explicit IsPrimaryDoctor fallback.");
      const legacyRoles: RoleCode[] = user.IsPrimaryDoctor ? ["DOCTOR"] : [];
      return {
        id: String(user.UserId),
        email: user.Email ?? fallback?.email ?? null,
        name: user.Name ?? fallback?.name ?? null,
        active: Boolean(user.Active),
        roles: legacyRoles,
        permissions: resolvePermissionsForRoles(legacyRoles),
      };
    }
    throw error;
  }
}

function mapLegacyRole(roles: RoleCode[], fallback?: UserRole): UserRole {
  if (roles.includes("DOCTOR")) return "DOCTOR";
  if (roles.includes("SUPER_ADMIN")) return "CLINIC_ADMIN";
  if (fallback) return fallback;
  return "RECEPTIONIST";
}

/** Call at every server action and route handler boundary before accessing clinic data. */
export async function requireUser(): Promise<AuthorizedActor> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  const context = await getAuthorizedUserContext(session.user.id, {
    email: session.user.email,
    name: session.user.name,
  });
  return {
    id: context.id,
    clinicId: session.user.clinicId || "local-clinic",
    role: mapLegacyRole(context.roles, session.user.role),
    status: context.active ? "ACTIVE" : "DISABLED",
    email: context.email ?? session.user.email ?? "",
    fullName: context.name ?? session.user.name ?? "",
    name: context.name ?? session.user.name ?? null,
    roles: context.roles,
    permissions: context.permissions,
    active: context.active,
  };
}

/** Explicit alias matching CLINIC-102 naming for live session + active DB user checks. */
export async function requireAuthenticatedUser(): Promise<AuthorizedActor> {
  return requireUser();
}

/** Enforces a single server-side permission loaded live from SQL Server. */
export async function requirePermission(permission: PermissionCode): Promise<AuthorizedUserContext> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  const context = await getAuthorizedUserContext(session.user.id, {
    email: session.user.email,
    name: session.user.name,
  });
  return assertPermission(context, permission);
}

/** Enforces that the user holds at least one of the listed permissions. */
export async function requireAnyPermission(
  permissions: readonly PermissionCode[],
): Promise<AuthorizedUserContext> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  const context = await getAuthorizedUserContext(session.user.id, {
    email: session.user.email,
    name: session.user.name,
  });
  return assertAnyPermission(context, permissions);
}

/** Enforces that the user holds at least one required role loaded live from SQL Server. */
export async function requireRole(
  allowedRoles: RoleCode | readonly RoleCode[],
): Promise<AuthorizedUserContext> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  const context = await getAuthorizedUserContext(session.user.id, {
    email: session.user.email,
    name: session.user.name,
  });
  return assertRole(context, allowedRoles);
}
