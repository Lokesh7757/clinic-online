export interface MigrationDefinition {
  version: string;
  fileName: string;
  phase: 1 | 2 | 3 | 4;
  description: string;
  destructive: boolean;
}

export interface AppliedMigrationRecord {
  version: string;
  fileName: string;
  checksum: string;
  appliedAt: string;
  executionMs?: number;
}

export interface MigrationPlan {
  targetDatabase: string;
  currentSchemaVersion: string | null;
  latestSchemaVersion: string;
  pending: MigrationDefinition[];
  applied: MigrationDefinition[];
  driftDetected: Array<{ version: string; reason: string }>;
  requiresPreUpgradeBackup: boolean;
}

export const SQLSERVER_MIGRATIONS: readonly MigrationDefinition[] = [
  {
    version: "001",
    fileName: "001_phase1_schema.sql",
    phase: 1,
    description: "Phase 1 core schema (Clinics, Users, Patients, Notes, Attachments, Licensing, AuditLogs)",
    destructive: false,
  },
  {
    version: "002",
    fileName: "002_indexes.sql",
    phase: 1,
    description: "Phase 1 performance and uniqueness indexes",
    destructive: false,
  },
  {
    version: "003",
    fileName: "003_seed_roles.sql",
    phase: 1,
    description: "Phase 1 seed roles and baseline reference rows",
    destructive: false,
  },
  {
    version: "004",
    fileName: "004_phase2_schema.sql",
    phase: 2,
    description: "Phase 2 OPD, consultations, prescriptions, masters, inventory, dispensing, and billing schema",
    destructive: false,
  },
  {
    version: "005",
    fileName: "005_phase2_indexes.sql",
    phase: 2,
    description: "Phase 2 indexes and constraints",
    destructive: false,
  },
  {
    version: "006",
    fileName: "006_phase3_localization.sql",
    phase: 3,
    description: "Phase 3 multilingual prescriptions, translations, templates, and print branding schema",
    destructive: false,
  },
  {
    version: "007",
    fileName: "007_phase4_ipd.sql",
    phase: 4,
    description: "Phase 4 IPD wards, beds, admissions, observations, notes, medicine orders, MAR, transfers, discharge, and billing",
    destructive: false,
  },
] as const;

export const LATEST_SCHEMA_VERSION =
  SQLSERVER_MIGRATIONS[SQLSERVER_MIGRATIONS.length - 1].version;

export function sortMigrations(migrations: readonly MigrationDefinition[]): MigrationDefinition[] {
  return [...migrations].sort((a, b) => a.version.localeCompare(b.version, "en", { numeric: true }));
}

export function validateMigrationSequence(migrations: readonly MigrationDefinition[]): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const seen = new Set<string>();
  const sorted = sortMigrations(migrations);

  for (const m of sorted) {
    if (!/^\d{3}$/.test(m.version)) {
      errors.push(`Invalid migration version format: ${m.version}`);
    }
    if (seen.has(m.version)) {
      errors.push(`Duplicate migration version detected: ${m.version}`);
    }
    seen.add(m.version);
    if (!m.fileName.endsWith(".sql")) {
      errors.push(`Migration ${m.version} must reference a .sql file: ${m.fileName}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function buildMigrationPlan(
  targetDatabase: string,
  appliedRecords: readonly AppliedMigrationRecord[],
  expectedChecksums?: Record<string, string>,
  migrations: readonly MigrationDefinition[] = SQLSERVER_MIGRATIONS,
): MigrationPlan {
  if (!targetDatabase.trim()) {
    throw new Error("Target database name must be explicitly configured before planning migrations.");
  }

  const ordered = sortMigrations(migrations);
  const appliedMap = new Map(appliedRecords.map((r) => [r.version, r]));
  const applied: MigrationDefinition[] = [];
  const pending: MigrationDefinition[] = [];
  const driftDetected: Array<{ version: string; reason: string }> = [];

  for (const m of ordered) {
    const record = appliedMap.get(m.version);
    if (record) {
      applied.push(m);
      if (record.fileName !== m.fileName) {
        driftDetected.push({
          version: m.version,
          reason: `Applied filename mismatch: expected ${m.fileName}, found ${record.fileName}.`,
        });
      }
      const expected = expectedChecksums?.[m.version];
      if (expected && record.checksum !== expected) {
        driftDetected.push({
          version: m.version,
          reason: `Applied migration ${m.version} checksum changed; never modify an already-applied migration.`,
        });
      }
    } else {
      pending.push(m);
    }
  }

  const currentSchemaVersion =
    applied.length > 0 ? applied[applied.length - 1].version : null;

  return {
    targetDatabase,
    currentSchemaVersion,
    latestSchemaVersion: ordered[ordered.length - 1]?.version ?? "000",
    pending,
    applied,
    driftDetected,
    requiresPreUpgradeBackup: applied.length > 0 && pending.length > 0,
  };
}
