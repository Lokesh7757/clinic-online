import { access, constants } from "node:fs/promises";
import { getSqlPool } from "@/lib/db/sqlserver";
import { getEnv } from "@/lib/env";
import { LATEST_SCHEMA_VERSION } from "@/lib/ops/migrations";
import { resolveClinicPaths } from "@/lib/ops/paths";

export type HealthStatus = "healthy" | "degraded" | "unavailable";

export interface ComponentHealth {
  status: HealthStatus;
  checkedAtUtc: string;
  details: Record<string, string | number | boolean | null>;
}

export interface OverallHealthReport {
  status: HealthStatus;
  service: string;
  version: string;
  expectedSchemaVersion: string;
  checkedAtUtc: string;
  components: {
    database: ComponentHealth;
    storage: ComponentHealth;
    licensing: ComponentHealth;
  };
}

export function getAppVersion(): string {
  return process.env.APP_VERSION?.trim() || "0.1.0";
}

export async function checkDatabaseHealth(): Promise<ComponentHealth> {
  const checkedAtUtc = new Date().toISOString();
  try {
    const pool = await getSqlPool();
    const res = await pool.request().query<{ ok: number }>("SELECT 1 AS ok;");
    const connected = res.recordset[0]?.ok === 1;
    return {
      status: connected ? "healthy" : "unavailable",
      checkedAtUtc,
      details: {
        engine: "sqlserver",
        connected,
        expectedSchemaVersion: LATEST_SCHEMA_VERSION,
      },
    };
  } catch {
    return {
      status: "unavailable",
      checkedAtUtc,
      details: {
        engine: "sqlserver",
        connected: false,
        fallbackDisabled: true,
        message: "SQL Server is unreachable. No automatic fallback database is used.",
      },
    };
  }
}

export async function checkStorageHealth(): Promise<ComponentHealth> {
  const checkedAtUtc = new Date().toISOString();
  const paths = resolveClinicPaths();
  try {
    await access(paths.attachmentsDir, constants.R_OK | constants.W_OK);
    return {
      status: "healthy",
      checkedAtUtc,
      details: {
        readable: true,
        writable: true,
        storageMode: "local-filesystem",
      },
    };
  } catch {
    return {
      status: "degraded",
      checkedAtUtc,
      details: {
        readable: false,
        writable: false,
        storageMode: "local-filesystem",
        message: "Local attachment storage directory is not yet initialized or writable.",
      },
    };
  }
}

export function checkLicensingHealth(): ComponentHealth {
  const checkedAtUtc = new Date().toISOString();
  const env = getEnv();
  const serviceConfigured = Boolean(env.LICENSE_SERVICE_URL);
  const publicKeyConfigured = Boolean(env.LICENSE_PUBLIC_KEY_PEM);
  const configured = serviceConfigured && publicKeyConfigured;

  return {
    status: configured ? "healthy" : "degraded",
    checkedAtUtc,
    details: {
      configured,
      serviceEndpointSet: serviceConfigured,
      publicKeySet: publicKeyConfigured,
      offlineGraceDays: env.LICENSE_OFFLINE_GRACE_DAYS,
      expiryMode: env.LICENSE_EXPIRY_MODE,
      verificationAlgorithm: "Ed25519",
      patientDataShared: false,
    },
  };
}

export async function checkOverallHealth(): Promise<OverallHealthReport> {
  const [database, storage] = await Promise.all([checkDatabaseHealth(), checkStorageHealth()]);
  const licensing = checkLicensingHealth();

  let status: HealthStatus = "healthy";
  if (database.status === "unavailable") {
    status = "unavailable";
  } else if (storage.status !== "healthy" || licensing.status !== "healthy") {
    status = "degraded";
  }

  return {
    status,
    service: "clinic-management-local",
    version: getAppVersion(),
    expectedSchemaVersion: LATEST_SCHEMA_VERSION,
    checkedAtUtc: new Date().toISOString(),
    components: {
      database,
      storage,
      licensing,
    },
  };
}
