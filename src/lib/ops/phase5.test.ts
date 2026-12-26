import { describe, expect, it } from "vitest";
import {
  backupConfigSchema,
  buildSqlBackupStatement,
  buildSqlVerifyStatement,
  isBackupDueToday,
  restoreRequestSchema,
  selectBackupsToPrune,
  validateRestoreSafety,
  type BackupMetadata,
} from "@/lib/ops/backup";
import { buildDiagnosticReport } from "@/lib/ops/diagnostics";
import { checkLicensingHealth } from "@/lib/ops/health";
import { buildLogEntry, sanitizeLogContext, sanitizeLogString } from "@/lib/ops/logger";
import {
  buildMigrationPlan,
  SQLSERVER_MIGRATIONS,
  validateMigrationSequence,
} from "@/lib/ops/migrations";
import { redactFilesystemPath, resolveClinicPaths } from "@/lib/ops/paths";
import { evaluateUpdateCompatibility, getCurrentUpdateStatus } from "@/lib/ops/updates";

const sampleBackupMeta: BackupMetadata = {
  backupId: "bkp_20261226_120000Z",
  createdAtUtc: "2026-12-26T12:00:00.000Z",
  backupType: "SCHEDULED",
  databaseName: "ClinicProduction",
  schemaVersion: "007",
  appVersion: "0.1.0",
  databaseBackupFile: "ClinicProduction_20261226_120000Z.bak",
  databaseChecksumSha256: "a".repeat(64),
  attachmentsIncluded: true,
  attachmentsArchiveFile: "ClinicProduction_20261226_120000Z_attachments.zip",
  configIncluded: false,
  encrypted: false,
  verifiedWithRestoreVerifyOnly: true,
  sizeBytes: 102400,
};

describe("Phase 5 — Migrations & Schema Management", () => {
  it("validates the built-in 001–007 SQL Server migration sequence", () => {
    const result = validateMigrationSequence(SQLSERVER_MIGRATIONS);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("detects duplicate migration versions", () => {
    const res = validateMigrationSequence([SQLSERVER_MIGRATIONS[0], SQLSERVER_MIGRATIONS[0]]);
    expect(res.valid).toBe(false);
    expect(res.errors[0]).toContain("Duplicate migration version");
  });

  it("requires explicit target database name", () => {
    expect(() => buildMigrationPlan("", [])).toThrow(/explicitly configured/i);
  });

  it("computes pending upgrades and detects checksum drift", () => {
    const plan = buildMigrationPlan(
      "ClinicTest",
      [
        {
          version: "001",
          fileName: "001_phase1_schema.sql",
          checksum: "old_hash",
          appliedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      { "001": "new_hash" },
    );
    expect(plan.currentSchemaVersion).toBe("001");
    expect(plan.pending.length).toBe(SQLSERVER_MIGRATIONS.length - 1);
    expect(plan.requiresPreUpgradeBackup).toBe(true);
    expect(plan.driftDetected).toHaveLength(1);
  });
});

describe("Phase 5 — Backup, Retention & Restore Safety", () => {
  it("validates backup config schema", () => {
    const parsed = backupConfigSchema.parse({
      backupDirectory: "C:\\ProgramData\\ClinicManagement\\backups",
      dailyBackupTime: "21:30",
      retentionDays: 30,
      maxBackupsToRetain: 14,
      includeAttachments: true,
      includeConfigSanitized: true,
      encrypted: false,
    });
    expect(parsed.retentionDays).toBe(30);
    expect(() =>
      backupConfigSchema.parse({ ...parsed, dailyBackupTime: "25:99" }),
    ).toThrow();
  });

  it("schedules daily backups correctly", () => {
    const now = new Date("2026-12-26T22:00:00.000Z");
    expect(isBackupDueToday("21:30", null, now)).toBe(true);
    expect(isBackupDueToday("21:30", new Date("2026-12-26T21:35:00.000Z"), now)).toBe(false);
    expect(isBackupDueToday("23:00", null, now)).toBe(false);
  });

  it("prunes backups exceeding age or max count", () => {
    const backups: BackupMetadata[] = [
      { ...sampleBackupMeta, backupId: "bkp_newest", createdAtUtc: "2026-12-26T10:00:00.000Z" },
      { ...sampleBackupMeta, backupId: "bkp_mid", createdAtUtc: "2026-12-20T10:00:00.000Z" },
      { ...sampleBackupMeta, backupId: "bkp_old", createdAtUtc: "2026-10-01T10:00:00.000Z" },
    ];
    const pruned = selectBackupsToPrune(backups, 30, 2, new Date("2026-12-26T12:00:00.000Z"));
    expect(pruned.map((b) => b.backupId)).toEqual(["bkp_old"]);
  });

  it("blocks unsafe restores (active overwrite, unverified, newer schema)", () => {
    const req = restoreRequestSchema.parse({
      backupId: "bkp_20261226_120000Z",
      confirmationPhrase: "CONFIRM RESTORE",
      preRestoreBackupCompleted: true,
      targetDatabaseName: "ClinicProduction",
      allowActiveOverwrite: false,
    });
    const blocked = validateRestoreSafety(req, "ClinicProduction", {
      ...sampleBackupMeta,
      verifiedWithRestoreVerifyOnly: false,
      schemaVersion: "999",
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reasons.length).toBeGreaterThanOrEqual(3);

    const allowed = validateRestoreSafety(
      { ...req, targetDatabaseName: "ClinicRestoreTest" },
      "ClinicProduction",
      sampleBackupMeta,
    );
    expect(allowed.allowed).toBe(true);
  });

  it("generates parameterized-safe SQL backup and verify statements", () => {
    expect(buildSqlBackupStatement("Clinic[Test]", "C:\\b\\a.bak")).toContain("CHECKSUM");
    expect(buildSqlVerifyStatement("C:\\b\\a.bak")).toContain("RESTORE VERIFYONLY");
  });
});

describe("Phase 5 — Logging, Diagnostics & Path Redaction", () => {
  it("redacts secrets, tokens, phone numbers, and sensitive context keys", () => {
    expect(sanitizeLogString("password=SuperSecret123; User=sa")).toContain("[REDACTED]");
    expect(sanitizeLogString("Bearer abcdefgh.123456")).toContain("Bearer [REDACTED]");
    expect(sanitizeLogString("Patient mobile 9876543210 called")).toContain("[REDACTED_PHONE]");
    const ctx = sanitizeLogContext({
      password: "secret",
      clinicalNote: "fever",
      okField: "healthy",
    }) as Record<string, unknown>;
    expect(ctx.password).toBe("[REDACTED]");
    expect(ctx.clinicalNote).toBe("[REDACTED]");
    expect(ctx.okField).toBe("healthy");
  });

  it("creates redacted runtime paths and diagnostic reports", () => {
    const paths = resolveClinicPaths("C:\\ProgramData\\ClinicManagement");
    expect(paths.attachmentsDir).toBe("C:\\ProgramData\\ClinicManagement\\attachments");
    expect(redactFilesystemPath(paths.backupsDir)).toBe(".../backups");

    const licensing = checkLicensingHealth();
    expect(licensing.details.patientDataShared).toBe(false);

    const report = buildDiagnosticReport(
      {
        status: "degraded",
        service: "clinic-management-local",
        version: "0.1.0",
        expectedSchemaVersion: "007",
        checkedAtUtc: new Date().toISOString(),
        components: {
          database: { status: "unavailable", checkedAtUtc: new Date().toISOString(), details: {} },
          storage: { status: "healthy", checkedAtUtc: new Date().toISOString(), details: {} },
          licensing,
        },
      },
      [buildLogEntry("info", "startup", "App started")],
    );
    expect(report.storage.attachmentsDirRedacted).toBe(".../attachments");
    expect(report.privacyNotice).toMatch(/excludes/i);
  });
});

describe("Phase 5 — Update Compatibility", () => {
  it("blocks downgrades and requires pre-update backup and signature verification", () => {
    const check = evaluateUpdateCompatibility({
      targetAppVersion: "0.2.0",
      currentSchemaVersion: "007",
      requiredSchemaVersion: "006",
      preUpdateBackupCompleted: false,
      signatureVerified: false,
    });
    expect(check.compatible).toBe(false);
    expect(check.reasons.length).toBeGreaterThanOrEqual(3);
  });

  it("disables automatic updates by default", () => {
    const status = getCurrentUpdateStatus();
    expect(status.autoUpdateEnabled).toBe(false);
    expect(status.signatureVerificationImplemented).toBe(false);
  });
});
