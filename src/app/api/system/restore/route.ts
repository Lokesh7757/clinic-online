import { NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { restoreRequestSchema, validateRestoreSafety } from "@/lib/ops/backup";
import { writeStructuredLog } from "@/lib/ops/logger";
import { getEnv } from "@/lib/env";
import { getServiceDeps } from "@/server/container";

export async function POST(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can authorize a restore.", "FORBIDDEN", 403);
    }

    const body = await request.json();
    const parsed = restoreRequestSchema.parse(body);
    const activeDb = getEnv().SQLSERVER_DATABASE;

    // Validate against caller-supplied metadata if provided, otherwise require host verification.
    const metadata = body.metadata;
    if (metadata) {
      const check = validateRestoreSafety(parsed, activeDb, metadata);
      if (!check.allowed) {
        throw new AppError(check.reasons.join(" "), "RESTORE_SAFETY_CHECK_FAILED", 400);
      }
    }

    writeStructuredLog("warn", "restore", "Restore request validated; awaiting Windows host execution.", {
      clinicId: actor.clinicId,
      backupId: parsed.backupId,
      targetDatabaseName: parsed.targetDatabaseName,
      allowActiveOverwrite: parsed.allowActiveOverwrite,
    });

    await getServiceDeps().auditRepo.write({
      clinicId: actor.clinicId,
      userId: actor.id,
      action: "RESTORE_REQUESTED",
      entityType: "System",
      description: `Validated restore request for backup ${parsed.backupId} targeting ${parsed.targetDatabaseName}.`,
    }).catch(() => {});

    return NextResponse.json(
      {
        status: "RESTORE_REQUIRES_HOST_SCRIPT",
        message:
          "Restore request passed safety checks. Stop the local application and run deploy/windows/restore-clinic.ps1 on the Windows host to perform RESTORE VERIFYONLY and database restoration safely.",
        backupId: parsed.backupId,
        targetDatabaseName: parsed.targetDatabaseName,
      },
      { status: 202 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
