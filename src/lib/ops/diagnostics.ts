import { getAppVersion, checkOverallHealth, type OverallHealthReport } from "@/lib/ops/health";
import { getRecentSanitizedLogs, type StructuredLogEntry } from "@/lib/ops/logger";
import { LATEST_SCHEMA_VERSION, SQLSERVER_MIGRATIONS } from "@/lib/ops/migrations";
import { resolveClinicPaths, redactFilesystemPath } from "@/lib/ops/paths";

export interface DiagnosticReport {
  generatedAtUtc: string;
  application: {
    name: string;
    version: string;
    nodeVersion: string;
    platform: string;
    lanModeEnabled: boolean;
  };
  database: {
    engine: "sqlserver";
    expectedSchemaVersion: string;
    migrationCount: number;
    latestMigrationFile: string;
  };
  storage: {
    dataDirRedacted: string;
    attachmentsDirRedacted: string;
    backupsDirRedacted: string;
    logsDirRedacted: string;
  };
  health: OverallHealthReport;
  recentLogs: StructuredLogEntry[];
  privacyNotice: string;
}

export function buildDiagnosticReport(
  health: OverallHealthReport,
  logs: StructuredLogEntry[] = getRecentSanitizedLogs(50),
): DiagnosticReport {
  const paths = resolveClinicPaths();
  const latest = SQLSERVER_MIGRATIONS[SQLSERVER_MIGRATIONS.length - 1];

  return {
    generatedAtUtc: new Date().toISOString(),
    application: {
      name: "General Physician Clinic Management System",
      version: getAppVersion(),
      nodeVersion: process.version,
      platform: process.platform,
      lanModeEnabled: process.env.LAN_MODE_ENABLED === "true",
    },
    database: {
      engine: "sqlserver",
      expectedSchemaVersion: LATEST_SCHEMA_VERSION,
      migrationCount: SQLSERVER_MIGRATIONS.length,
      latestMigrationFile: latest.fileName,
    },
    storage: {
      dataDirRedacted: redactFilesystemPath(paths.dataDir),
      attachmentsDirRedacted: redactFilesystemPath(paths.attachmentsDir),
      backupsDirRedacted: redactFilesystemPath(paths.backupsDir),
      logsDirRedacted: redactFilesystemPath(paths.logsDir),
    },
    health,
    recentLogs: logs,
    privacyNotice:
      "This diagnostic report intentionally excludes database credentials, AUTH_SECRET, license keys, raw local paths, and patient clinical data.",
  };
}

export async function generateDiagnosticReport(): Promise<DiagnosticReport> {
  const health = await checkOverallHealth();
  return buildDiagnosticReport(health);
}
