import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sql from "mssql";
import { buildSqlConfig } from "@/lib/db/sqlserver";
import {
  buildMigrationPlan,
  SQLSERVER_MIGRATIONS,
  validateMigrationSequence,
  type AppliedMigrationRecord,
} from "@/lib/ops/migrations";

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

async function ensureHistoryTable(pool: sql.ConnectionPool): Promise<void> {
  await pool.request().batch(`
    IF OBJECT_ID(N'dbo.SchemaMigrations', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.SchemaMigrations (
        Version NVARCHAR(10) NOT NULL PRIMARY KEY,
        FileName NVARCHAR(255) NOT NULL,
        ChecksumSha256 CHAR(64) NOT NULL,
        AppliedAtUtc DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        ExecutionMs INT NOT NULL
      );
    END;
  `);
}

async function main() {
  const targetDb = process.env.SQLSERVER_DATABASE?.trim();
  if (!targetDb) {
    throw new Error("SQLSERVER_DATABASE must be explicitly set before running db:migrate.");
  }

  const sequenceCheck = validateMigrationSequence(SQLSERVER_MIGRATIONS);
  if (!sequenceCheck.valid) {
    throw new Error(`Invalid migration sequence: ${sequenceCheck.errors.join("; ")}`);
  }

  const migrationsDir = path.resolve(process.cwd(), "database", "sqlserver");
  const checksums: Record<string, string> = {};
  const contents: Record<string, string> = {};
  for (const m of SQLSERVER_MIGRATIONS) {
    const raw = await readFile(path.join(migrationsDir, m.fileName), "utf8");
    contents[m.version] = raw;
    checksums[m.version] = sha256(raw);
  }

  const pool = await new sql.ConnectionPool(buildSqlConfig()).connect();
  try {
    await ensureHistoryTable(pool);
    const existing = await pool.request().query<{
      Version: string;
      FileName: string;
      ChecksumSha256: string;
      AppliedAtUtc: Date;
    }>("SELECT Version, FileName, ChecksumSha256, AppliedAtUtc FROM dbo.SchemaMigrations ORDER BY Version ASC;");

    const applied: AppliedMigrationRecord[] = existing.recordset.map((r) => ({
      version: r.Version,
      fileName: r.FileName,
      checksum: r.ChecksumSha256.trim(),
      appliedAt: r.AppliedAtUtc.toISOString(),
    }));

    const plan = buildMigrationPlan(targetDb, applied, checksums);
    if (plan.driftDetected.length > 0) {
      throw new Error(
        `Migration drift detected:\n${plan.driftDetected.map((d) => `- ${d.version}: ${d.reason}`).join("\n")}`,
      );
    }

    if (plan.requiresPreUpgradeBackup && process.env.PRE_UPGRADE_BACKUP_CONFIRMED !== "true") {
      throw new Error(
        "Pending upgrade migrations detected on an existing database. Complete a verified SQL backup first and re-run with PRE_UPGRADE_BACKUP_CONFIRMED=true.",
      );
    }

    if (plan.pending.length === 0) {
      console.info(`Database [${targetDb}] is already at latest schema version ${plan.latestSchemaVersion}.`);
      return;
    }

    for (const m of plan.pending) {
      const start = Date.now();
      const script = contents[m.version];
      console.info(`Applying migration ${m.version} (${m.fileName}) to [${targetDb}]...`);
      const tx = new sql.Transaction(pool);
      await tx.begin();
      try {
        await new sql.Request(tx).batch(script);
        const executionMs = Date.now() - start;
        await new sql.Request(tx)
          .input("version", sql.NVarChar(10), m.version)
          .input("fileName", sql.NVarChar(255), m.fileName)
          .input("checksum", sql.Char(64), checksums[m.version])
          .input("executionMs", sql.Int, executionMs)
          .query(`
            INSERT INTO dbo.SchemaMigrations (Version, FileName, ChecksumSha256, ExecutionMs)
            VALUES (@version, @fileName, @checksum, @executionMs);
          `);
        await tx.commit();
        console.info(`Applied ${m.version} in ${executionMs}ms.`);
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw new Error(`Migration ${m.version} (${m.fileName}) failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
