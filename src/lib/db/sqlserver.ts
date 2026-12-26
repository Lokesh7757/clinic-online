import sql from "mssql";
import { getEnv } from "@/lib/env";

type SqlPoolCache = {
  pool: sql.ConnectionPool | null;
  promise: Promise<sql.ConnectionPool> | null;
};

const globalForSql = globalThis as typeof globalThis & { sqlServerCache?: SqlPoolCache };
const cache = globalForSql.sqlServerCache ?? { pool: null, promise: null };
globalForSql.sqlServerCache = cache;

export function buildSqlConfig(): sql.config {
  const e = getEnv();
  return {
    server: e.SQLSERVER_HOST,
    port: e.SQLSERVER_INSTANCE ? undefined : e.SQLSERVER_PORT,
    database: e.SQLSERVER_DATABASE,
    user: e.SQLSERVER_USER,
    password: e.SQLSERVER_PASSWORD,
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30_000,
    },
    options: {
      instanceName: e.SQLSERVER_INSTANCE,
      encrypt: e.SQLSERVER_ENCRYPT,
      trustServerCertificate: e.SQLSERVER_TRUST_SERVER_CERT,
      enableArithAbort: true,
      useUTC: true,
    },
    connectionTimeout: 10_000,
    requestTimeout: 15_000,
  };
}

export async function getSqlPool(): Promise<sql.ConnectionPool> {
  if (cache.pool?.connected) return cache.pool;
  if (!cache.promise) {
    cache.promise = new sql.ConnectionPool(buildSqlConfig()).connect();
  }
  try {
    cache.pool = await cache.promise;
    return cache.pool;
  } catch (error) {
    cache.promise = null;
    cache.pool = null;
    throw error;
  }
}

export async function withSqlTransaction<T>(
  work: (tx: sql.Transaction) => Promise<T>,
): Promise<T> {
  const pool = await getSqlPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const result = await work(tx);
    await tx.commit();
    return result;
  } catch (error) {
    try {
      await tx.rollback();
    } catch {
      // Preserve the original failure rather than masking it with rollback errors.
    }
    throw error;
  }
}

export { sql };
