
import sql from "mssql/msnodesqlv8";
import { env } from "@/lib/env";

type SqlPool = InstanceType<typeof sql.ConnectionPool>;

type SqlCache = {
  pool: SqlPool | null;
  promise: Promise<SqlPool> | null;
};

const globalForSql = globalThis as typeof globalThis & {
  sqlCache?: SqlCache;
};

const cache: SqlCache = globalForSql.sqlCache ?? {
  pool: null,
  promise: null,
};

globalForSql.sqlCache = cache;

export async function connectSQLServer(): Promise<SqlPool> {
  if (cache.pool?.connected) {
    return cache.pool;
  }

  if (!cache.promise) {
    const pool = new sql.ConnectionPool({
      server: env.SQLSERVER_SERVER,
      database: env.SQLSERVER_DATABASE,

      // Explicit ODBC driver required by this installation.
      driver: "ODBC Driver 18 for SQL Server",

      options: {
        trustedConnection: true,
        trustServerCertificate:
          env.SQLSERVER_TRUST_SERVER_CERTIFICATE,
      },

      connectionTimeout: 10000,
      requestTimeout: 15000,

      pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
      },
    });

    cache.promise = pool.connect()
      .then(() => {
        cache.pool = pool;
        return pool;
      })
      .catch(async (error) => {
        cache.pool = null;
        cache.promise = null;

        try {
          await pool.close();
        } catch {
          // Preserve the original connection error.
        }

        throw error;
      });
  }

  return cache.promise;
}
