import sql from "mssql/msnodesqlv8";

type SqlPool = InstanceType<typeof sql.ConnectionPool>;

type SqlCache = {
  pool: SqlPool | null;
  promise: Promise<SqlPool> | null;
};

const globalForLicensing = globalThis as typeof globalThis & {
  licensingSqlCache?: SqlCache;
};

const cache: SqlCache = globalForLicensing.licensingSqlCache ?? {
  pool: null,
  promise: null,
};

globalForLicensing.licensingSqlCache = cache;

/**
 * Connects strictly to the central licensing database (ClinicLicensing).
 * Never shares a pool with the local medical database (ClinicManagement).
 */
export async function connectLicensingSQLServer(): Promise<SqlPool> {
  if (cache.pool?.connected) {
    return cache.pool;
  }

  if (!cache.promise) {
    const server = process.env.LICENSING_SQLSERVER_SERVER?.trim() || "localhost\\SQLEXPRESS";
    const database = process.env.LICENSING_SQLSERVER_DATABASE?.trim() || "ClinicLicensing";
    const trustServerCertificate = process.env.LICENSING_SQLSERVER_TRUST_SERVER_CERTIFICATE === "true";

    const pool = new sql.ConnectionPool({
      server,
      database,
      driver: "ODBC Driver 18 for SQL Server",
      options: {
        trustedConnection: true,
        trustServerCertificate,
      },
      connectionTimeout: 10000,
      requestTimeout: 15000,
      pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
      },
    });

    cache.promise = pool
      .connect()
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
          // Preserve original connection error
        }
        throw error;
      });
  }

  return cache.promise;
}
