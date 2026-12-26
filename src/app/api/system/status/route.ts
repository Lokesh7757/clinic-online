import { NextResponse } from "next/server";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { backupMetadataSchema, type BackupMetadata } from "@/lib/ops/backup";
import { checkOverallHealth, getAppVersion } from "@/lib/ops/health";
import { LATEST_SCHEMA_VERSION, SQLSERVER_MIGRATIONS } from "@/lib/ops/migrations";
import { resolveClinicPaths, redactFilesystemPath } from "@/lib/ops/paths";

async function readBackupSummary(backupsDir: string) {
  try {
    const files = (await readdir(backupsDir)).filter((f) => f.endsWith(".metadata.json"));
    const verified: BackupMetadata[] = [];
    for (const file of files) {
      try {
        const raw = await readFile(path.join(backupsDir, file), "utf8");
        const parsed = backupMetadataSchema.safeParse(JSON.parse(raw));
        if (parsed.success && parsed.data.verifiedWithRestoreVerifyOnly) {
          verified.push(parsed.data);
        }
      } catch {
        // Ignore invalid metadata files.
      }
    }
    verified.sort(
      (a, b) => new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime(),
    );
    const latest = verified[0] ?? null;
    return {
      totalMetadataFiles: files.length,
      verifiedBackupsCount: verified.length,
      lastSuccessfulBackupId: latest?.backupId ?? null,
      lastSuccessfulBackupAtUtc: latest?.createdAtUtc ?? null,
    };
  } catch {
    return {
      totalMetadataFiles: 0,
      verifiedBackupsCount: 0,
      lastSuccessfulBackupId: null,
      lastSuccessfulBackupAtUtc: null,
    };
  }
}

export async function GET() {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can view system status.", "FORBIDDEN", 403);
    }

    const paths = resolveClinicPaths();
    const [health, backupSummary] = await Promise.all([
      checkOverallHealth(),
      readBackupSummary(paths.backupsDir),
    ]);

    return NextResponse.json({
      appVersion: getAppVersion(),
      expectedSchemaVersion: LATEST_SCHEMA_VERSION,
      migrationCount: SQLSERVER_MIGRATIONS.length,
      pendingMigrationsCount: health.components.database.details.connected
        ? 0
        : SQLSERVER_MIGRATIONS.length,
      lanModeEnabled: process.env.LAN_MODE_ENABLED === "true",
      paths: {
        data: redactFilesystemPath(paths.dataDir),
        attachments: redactFilesystemPath(paths.attachmentsDir),
        backups: redactFilesystemPath(paths.backupsDir),
        logs: redactFilesystemPath(paths.logsDir),
        config: redactFilesystemPath(paths.configDir),
      },
      backupSummary,
      licensingSummary: {
        configured: health.components.licensing.details.configured,
        offlineGraceDays: health.components.licensing.details.offlineGraceDays,
        expiryMode: health.components.licensing.details.expiryMode,
        patientDataShared: false,
      },
      health,
      sqlServerVerification: "PENDING_LOCAL_INSTALL",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
