import "dotenv/config";
import sql from "mssql";
import { buildSqlConfig } from "@/lib/db/sqlserver";
import {
  buildMigrationPlan,
  SQLSERVER_MIGRATIONS,
  type AppliedMigrationRecord,
} from "@/lib/ops/migrations";

async function main() {
  const targetDb = process.env.SQLSERVER_DATABASE?.trim();
  if (!targetDb) {
    throw new Error("SQLSERVER_DATABASE must be explicitly set before running db:status.");
  }

  const pool = await new sql.ConnectionPool(buildSqlConfig()).connect();
  try {
    const tableCheck = await pool
      .request()
      .query<{ existsCount: number }>(
        "SELECT COUNT(*) AS existsCount FROM sys.tables WHERE name = N'SchemaMigrations';",
      );

    let applied: AppliedMigrationRecord[] = [];
    if ((tableCheck.recordset[0]?.existsCount ?? 0) > 0) {
      const rows = await pool.request().query<{
        Version: string;
        FileName: string;
        ChecksumSha256: string;
        AppliedAtUtc: Date;
      }>("SELECT Version, FileName, ChecksumSha256, AppliedAtUtc FROM dbo.SchemaMigrations ORDER BY Version ASC;");
      applied = rows.recordset.map((r) => ({
        version: r.Version,
        fileName: r.FileName,
        checksum: r.ChecksumSha256.trim(),
        appliedAt: r.AppliedAtUtc.toISOString(),
      }));
    }

    const plan = buildMigrationPlan(targetDb, applied);
    console.info(
      JSON.stringify(
        {
          targetDatabase: plan.targetDatabase,
          currentSchemaVersion: plan.currentSchemaVersion,
          latestSchemaVersion: plan.latestSchemaVersion,
          appliedCount: plan.applied.length,
          pendingCount: plan.pending.length,
          pending: plan.pending.map((m) => ({ version: m.version, fileName: m.fileName })),
          totalManifestMigrations: SQLSERVER_MIGRATIONS.length,
          requiresPreUpgradeBackup: plan.requiresPreUpgradeBackup,
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
