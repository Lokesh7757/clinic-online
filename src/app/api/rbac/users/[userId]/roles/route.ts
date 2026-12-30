import sql from "mssql/msnodesqlv8";
import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { assertCanAssignRoles, ROLE_CODES } from "@/lib/rbac";
import { requirePermission } from "@/lib/require-user";
import { connectSQLServer } from "@/lib/sqlserver";

const updateUserRolesSchema = z.object({
  roles: z.array(z.enum(ROLE_CODES)).min(1, "Assign at least one role."),
});

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const actor = await requirePermission("users.manage");
    const { userId } = await context.params;

    if (!/^\d+$/.test(userId)) {
      throw new AppError("Invalid user identifier.", "INVALID_USER_ID", 400);
    }

    const parsed = updateUserRolesSchema.parse(await request.json());
    const uniqueRoles = Array.from(new Set(parsed.roles));

    // Enforce privilege escalation guard (blocks self-role modification and non-SUPER_ADMIN escalation).
    assertCanAssignRoles(actor, userId, uniqueRoles);

    const pool = await connectSQLServer();
    const tx = new sql.Transaction(pool);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const targetRes = await new sql.Request(tx)
        .input("targetUserId", sql.BigInt, userId)
        .query<{ UserId: string; Name: string; Email: string; Active: boolean; IsPrimaryDoctor: boolean }>(`
          SELECT TOP (1)
            CONVERT(NVARCHAR(32), UserId) AS UserId,
            Name,
            Email,
            Active,
            IsPrimaryDoctor
          FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)
          WHERE UserId = @targetUserId;
        `);

      const target = targetRes.recordset[0];
      if (!target) {
        throw new AppError("User not found.", "USER_NOT_FOUND", 404);
      }

      // Protect primary doctor account from losing clinical DOCTOR access.
      if (target.IsPrimaryDoctor && !uniqueRoles.includes("DOCTOR")) {
        throw new AppError(
          "The primary doctor account must retain the DOCTOR role.",
          "PRIMARY_DOCTOR_PROTECTED",
          409,
        );
      }

      const previousRolesRes = await new sql.Request(tx)
        .input("targetUserId", sql.BigInt, userId)
        .query<{ RoleCode: string }>(`
          SELECT r.RoleCode
          FROM dbo.UserRoles ur
          INNER JOIN dbo.Roles r ON r.RoleId = ur.RoleId
          WHERE ur.UserId = @targetUserId;
        `);
      const previousRoles = previousRolesRes.recordset.map((r) => r.RoleCode);

      // Protect against removing SUPER_ADMIN from the last active SUPER_ADMIN user.
      if (previousRoles.includes("SUPER_ADMIN") && !uniqueRoles.includes("SUPER_ADMIN")) {
        const adminCountRes = await new sql.Request(tx)
          .input("targetUserId", sql.BigInt, userId)
          .query<{ OtherAdminCount: number }>(`
            SELECT COUNT(DISTINCT u.UserId) AS OtherAdminCount
            FROM dbo.UserRoles ur
            INNER JOIN dbo.Roles r ON r.RoleId = ur.RoleId
            INNER JOIN dbo.Users u ON u.UserId = ur.UserId
            WHERE r.RoleCode = 'SUPER_ADMIN'
              AND r.IsActive = 1
              AND u.Active = 1
              AND u.UserId <> @targetUserId;
          `);
        const otherAdmins = Number(adminCountRes.recordset[0]?.OtherAdminCount ?? 0);
        if (otherAdmins === 0) {
          throw new AppError(
            "Cannot remove SUPER_ADMIN from the last active Super Admin account.",
            "LAST_SUPER_ADMIN_PROTECTED",
            409,
          );
        }
      }

      const roleRowsRes = await new sql.Request(tx).query<{
        RoleId: string;
        RoleCode: string;
      }>(`
        SELECT CONVERT(NVARCHAR(32), RoleId) AS RoleId, RoleCode
        FROM dbo.Roles
        WHERE IsActive = 1;
      `);

      const roleIdByCode = new Map(
        roleRowsRes.recordset.map((row) => [row.RoleCode, row.RoleId]),
      );

      for (const code of uniqueRoles) {
        if (!roleIdByCode.has(code)) {
          throw new AppError(`Role '${code}' is not active or does not exist.`, "INVALID_ROLE", 400);
        }
      }

      await new sql.Request(tx)
        .input("targetUserId", sql.BigInt, userId)
        .query(`
          DELETE FROM dbo.UserRoles
          WHERE UserId = @targetUserId;
        `);

      for (const code of uniqueRoles) {
        const roleId = roleIdByCode.get(code)!;
        await new sql.Request(tx)
          .input("targetUserId", sql.BigInt, userId)
          .input("roleId", sql.BigInt, roleId)
          .input("actorUserId", sql.BigInt, actor.id)
          .query(`
            INSERT INTO dbo.UserRoles (UserId, RoleId, AssignedByUserId)
            VALUES (@targetUserId, @roleId, @actorUserId);
          `);
      }

      await new sql.Request(tx)
        .input("actorUserId", sql.BigInt, actor.id)
        .input("targetUserId", sql.BigInt, userId)
        .input("action", sql.NVarChar(60), "USER_ROLES_UPDATED")
        .input(
          "details",
          sql.NVarChar(1000),
          JSON.stringify({ previousRoles, roles: uniqueRoles }),
        )
        .query(`
          INSERT INTO dbo.RbacAuditLogs (ActorUserId, TargetUserId, Action, Details)
          VALUES (@actorUserId, @targetUserId, @action, @details);
        `);

      await tx.commit();

      return NextResponse.json({
        userId,
        previousRoles,
        roles: uniqueRoles,
      });
    } catch (txError) {
      try {
        await tx.rollback();
      } catch {
        // Ignore rollback failure if transaction already aborted.
      }
      throw txError;
    }
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.issues[0]?.message ?? "Invalid role assignment payload.",
          },
        },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
