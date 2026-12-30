import sql from "mssql/msnodesqlv8";
import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { assertCanModifyUserRoles, ROLE_CODES } from "@/lib/rbac";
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

    // Enforce privilege escalation guard (blocks self-role modification).
    assertCanModifyUserRoles(actor, userId);

    const parsed = updateUserRolesSchema.parse(await request.json());
    const uniqueRoles = Array.from(new Set(parsed.roles));

    const pool = await connectSQLServer();
    const tx = new sql.Transaction(pool);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const targetRes = await new sql.Request(tx)
        .input("targetUserId", sql.BigInt, userId)
        .query<{ UserId: string; Name: string; Email: string }>(`
          SELECT TOP (1)
            CONVERT(NVARCHAR(32), UserId) AS UserId,
            Name,
            Email
          FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)
          WHERE UserId = @targetUserId;
        `);

      if (targetRes.recordset.length === 0) {
        throw new AppError("User not found.", "USER_NOT_FOUND", 404);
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
          JSON.stringify({ roles: uniqueRoles }),
        )
        .query(`
          INSERT INTO dbo.RbacAuditLogs (ActorUserId, TargetUserId, Action, Details)
          VALUES (@actorUserId, @targetUserId, @action, @details);
        `);

      await tx.commit();

      return NextResponse.json({
        userId,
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
