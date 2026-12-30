import { NextResponse } from "next/server";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import {
  backupConfigSchema,
  backupMetadataSchema,
  DEFAULT_BACKUP_CONFIG,
  type BackupMetadata,
} from "@/lib/ops/backup";
import { writeStructuredLog } from "@/lib/ops/logger";
import { resolveClinicPaths, redactFilesystemPath } from "@/lib/ops/paths";
import { getServiceDeps } from "@/server/container";

async function listBackupMetadata(backupDir: string): Promise<BackupMetadata[]> {
  try {
    const entries = await readdir(backupDir);
    const metaFiles = entries.filter((f) => f.endsWith(".metadata.json"));
    const items: BackupMetadata[] = [];
    for (const file of metaFiles) {
      try {
        const raw = await readFile(path.join(backupDir, file), "utf8");
        const parsed = backupMetadataSchema.safeParse(JSON.parse(raw));
        if (parsed.success) items.push(parsed.data);
      } catch {
        // Skip unreadable or invalid metadata entries safely.
      }
    }
    return items.sort((a, b) => new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime());
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can manage backups.", "FORBIDDEN", 403);
    }

    const paths = resolveClinicPaths();
    const backups = await listBackupMetadata(paths.backupsDir);
    return NextResponse.json({
      config: {
        ...DEFAULT_BACKUP_CONFIG,
        backupDirectory: redactFilesystemPath(paths.backupsDir),
      },
      backups,
      schedulerScript: "deploy/windows/backup-daily.ps1",
      liveSqlBackupStatus: "PENDING_SQL_SERVER_EXPRESS",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can configure or trigger backups.", "FORBIDDEN", 403);
    }

    const body = await request.json();
    const config = backupConfigSchema.parse(body.config ?? DEFAULT_BACKUP_CONFIG);

    writeStructuredLog("info", "backup", "Backup configuration validated by clinic administrator.", {
      clinicId: actor.clinicId,
      retentionDays: config.retentionDays,
      maxBackupsToRetain: config.maxBackupsToRetain,
      includeAttachments: config.includeAttachments,
      encrypted: config.encrypted,
    });

    await getServiceDeps().auditRepo.write({
      clinicId: actor.clinicId,
      userId: actor.id,
      action: "BACKUP_CONFIG_UPDATED",
      entityType: "System",
      description: `Validated backup settings (daily ${config.dailyBackupTime}, retain ${config.retentionDays} days / ${config.maxBackupsToRetain} backups).`,
    }).catch(() => {});

    return NextResponse.json(
      {
        status: "BACKUP_TRIGGER_REQUIRES_HOST_SCRIPT",
        message:
          "Backup configuration validated. Execute deploy/windows/backup-daily.ps1 on the Windows host once SQL Server Express is installed to create a verified .bak backup.",
        config: {
          ...config,
          backupDirectory: redactFilesystemPath(config.backupDirectory),
        },
      },
      { status: 202 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
