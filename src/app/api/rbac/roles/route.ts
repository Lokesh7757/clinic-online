import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { connectSQLServer } from "@/lib/sqlserver";

export async function GET() {
  try {
    await requirePermission("users.manage");
    const pool = await connectSQLServer();

    const rolesRes = await pool.request().query<{
      RoleId: number;
      RoleCode: string;
      RoleName: string;
      Description: string | null;
      IsActive: boolean;
    }>(`
      SELECT RoleId, RoleCode, RoleName, Description, IsActive
      FROM dbo.Roles
      ORDER BY RoleCode ASC;
    `);

    const permsRes = await pool.request().query<{
      RoleCode: string;
      PermissionCode: string;
      Module: string;
      Description: string | null;
    }>(`
      SELECT r.RoleCode, p.PermissionCode, p.Module, p.Description
      FROM dbo.RolePermissions rp
      INNER JOIN dbo.Roles r ON r.RoleId = rp.RoleId
      INNER JOIN dbo.Permissions p ON p.PermissionId = rp.PermissionId
      ORDER BY r.RoleCode ASC, p.PermissionCode ASC;
    `);

    const permsByRole = new Map<string, string[]>();
    for (const row of permsRes.recordset) {
      const list = permsByRole.get(row.RoleCode) ?? [];
      list.push(row.PermissionCode);
      permsByRole.set(row.RoleCode, list);
    }

    const roles = rolesRes.recordset.map((role) => ({
      roleId: role.RoleId,
      roleCode: role.RoleCode,
      roleName: role.RoleName,
      description: role.Description,
      isActive: Boolean(role.IsActive),
      permissions: permsByRole.get(role.RoleCode) ?? [],
    }));

    return NextResponse.json({ roles });
  } catch (error) {
    return errorResponse(error);
  }
}
