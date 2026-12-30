import { z } from "zod";
import { LATEST_SCHEMA_VERSION } from "@/lib/ops/migrations";

export const backupConfigSchema = z.object({
  backupDirectory: z.string().min(3).max(260),
  dailyBackupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Must be HH:mm (24-hour)"),
  retentionDays: z.number().int().min(7).max(3650),
  maxBackupsToRetain: z.number().int().min(3).max(365),
  includeAttachments: z.boolean().default(true),
  includeConfigSanitized: z.boolean().default(true),
  encrypted: z.boolean().default(false),
});

export type BackupConfig = z.infer<typeof backupConfigSchema>;

export const backupMetadataSchema = z.object({
  backupId: z.string().min(6),
  createdAtUtc: z.string().datetime(),
  backupType: z.enum(["MANUAL", "SCHEDULED", "PRE_UPGRADE", "PRE_RESTORE"]),
  databaseName: z.string().min(1),
  schemaVersion: z.string().min(1),
  appVersion: z.string().min(1),
  databaseBackupFile: z.string().min(1),
  databaseChecksumSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  attachmentsIncluded: z.boolean(),
  attachmentsArchiveFile: z.string().optional(),
  configIncluded: z.boolean(),
  encrypted: z.boolean(),
  verifiedWithRestoreVerifyOnly: z.boolean(),
  sizeBytes: z.number().int().nonnegative(),
});

export type BackupMetadata = z.infer<typeof backupMetadataSchema>;

export const restoreRequestSchema = z.object({
  backupId: z.string().min(6),
  confirmationPhrase: z.literal("CONFIRM RESTORE"),
  preRestoreBackupCompleted: z.literal(true),
  targetDatabaseName: z.string().min(1),
  allowActiveOverwrite: z.boolean().default(false),
});

export type RestoreRequest = z.infer<typeof restoreRequestSchema>;

export function selectBackupsToPrune(
  backups: readonly BackupMetadata[],
  retentionDays: number,
  maxBackupsToRetain: number,
  nowUtc = new Date(),
): BackupMetadata[] {
  const sortedNewestFirst = [...backups].sort(
    (a, b) => new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime(),
  );
  const cutoffMs = nowUtc.getTime() - retentionDays * 24 * 60 * 60 * 1000;
  const toPrune: BackupMetadata[] = [];

  for (let i = 0; i < sortedNewestFirst.length; i += 1) {
    const b = sortedNewestFirst[i];
    const ageExceeded = new Date(b.createdAtUtc).getTime() < cutoffMs;
    const countExceeded = i >= maxBackupsToRetain;
    if (ageExceeded || countExceeded) {
      toPrune.push(b);
    }
  }
  return toPrune;
}

export function isBackupDueToday(
  dailyBackupTime: string,
  lastBackupAtUtc: Date | null,
  nowUtc = new Date(),
): boolean {
  const [hourStr, minStr] = dailyBackupTime.split(":");
  const scheduledHour = Number(hourStr);
  const scheduledMin = Number(minStr);
  const scheduledMinutes = scheduledHour * 60 + scheduledMin;
  const currentMinutes = nowUtc.getUTCHours() * 60 + nowUtc.getUTCMinutes();
  if (currentMinutes < scheduledMinutes) return false;
  if (!lastBackupAtUtc) return true;
  return (
    lastBackupAtUtc.getUTCFullYear() !== nowUtc.getUTCFullYear() ||
    lastBackupAtUtc.getUTCMonth() !== nowUtc.getUTCMonth() ||
    lastBackupAtUtc.getUTCDate() !== nowUtc.getUTCDate()
  );
}

export function validateRestoreSafety(
  request: RestoreRequest,
  activeDatabaseName: string,
  metadata: BackupMetadata,
): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (!metadata.verifiedWithRestoreVerifyOnly) {
    reasons.push("Backup has not passed RESTORE VERIFYONLY integrity verification.");
  }
  if (
    request.targetDatabaseName.toLowerCase() === activeDatabaseName.toLowerCase() &&
    !request.allowActiveOverwrite
  ) {
    reasons.push(
      "Refusing to overwrite the active production database without explicit allowActiveOverwrite confirmation.",
    );
  }
  if (!request.preRestoreBackupCompleted) {
    reasons.push("A pre-restore backup must be completed before restoring.");
  }
  if (metadata.schemaVersion > LATEST_SCHEMA_VERSION) {
    reasons.push(
      `Backup schema version ${metadata.schemaVersion} is newer than supported app schema ${LATEST_SCHEMA_VERSION}.`,
    );
  }

  return { allowed: reasons.length === 0, reasons };
}

export function buildSqlBackupStatement(databaseName: string, destinationPath: string): string {
  const safeDb = databaseName.replace(/[\[\]]/g, "");
  const safePath = destinationPath.replace(/'/g, "''");
  return `BACKUP DATABASE [${safeDb}] TO DISK = N'${safePath}' WITH INIT, CHECKSUM, STATS = 10;`;
}

export function buildSqlVerifyStatement(backupPath: string): string {
  const safePath = backupPath.replace(/'/g, "''");
  return `RESTORE VERIFYONLY FROM DISK = N'${safePath}' WITH CHECKSUM;`;
}

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  backupDirectory: "C:\\ProgramData\\ClinicManagement\\backups",
  dailyBackupTime: "21:30",
  retentionDays: 30,
  maxBackupsToRetain: 30,
  includeAttachments: true,
  includeConfigSanitized: true,
  encrypted: false,
};
