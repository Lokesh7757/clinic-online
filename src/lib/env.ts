import { z } from "zod";
import { DEFAULT_CLINIC_TIMEZONE } from "@/lib/constants";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must contain at least 32 characters"),
  DATABASE_TYPE: z.enum(["mongodb", "sqlserver"]).default("sqlserver"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  CLINIC_TIMEZONE: z.string().default(DEFAULT_CLINIC_TIMEZONE).refine((timezone) => {
    try { new Intl.DateTimeFormat("en", { timeZone: timezone }); return true; } catch { return false; }
  }, "CLINIC_TIMEZONE must be a valid IANA timezone"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // Legacy MongoDB (kept optional so SQL Server local-first mode works without MongoDB)
  MONGODB_URI: z.string().refine(
    (uri) => uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"),
    "MONGODB_URI must use MongoDB's mongodb:// or mongodb+srv:// scheme",
  ).optional(),

  // Local SQL Server Express configuration (supports both HEAD msnodesqlv8 and Phase 1-7 tedious env vars)
  SQLSERVER_SERVER: z.string().trim().min(1, "SQLSERVER_SERVER must not be empty").default("localhost\\SQLEXPRESS"),
  SQLSERVER_TRUST_SERVER_CERTIFICATE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SQLSERVER_HOST: z.string().min(1).default("localhost"),
  SQLSERVER_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SQLSERVER_INSTANCE: z.string().min(1).optional(),
  SQLSERVER_DATABASE: z.string().trim().min(1, "SQLSERVER_DATABASE must not be empty").default("ClinicManagement"),
  SQLSERVER_USER: z.string().min(1).optional(),
  SQLSERVER_PASSWORD: z.string().min(1).optional(),
  SQLSERVER_ENCRYPT: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  SQLSERVER_TRUST_SERVER_CERT: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),

  // Authorization policy (configurable without code changes)
  CLINIC_ADMIN_PATIENT_ACCESS: z.enum(["full", "read_demographics", "none"]).default("full"),

  // Local protected attachment storage
  UPLOAD_STORAGE_ROOT: z.string().min(1).default("./storage/patient-attachments"),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().max(25 * 1024 * 1024).default(5 * 1024 * 1024),
  UPLOAD_ALLOW_PDF: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),

  // Cloud licensing boundary (public verification key only — never private signing key)
  LICENSE_SERVICE_URL: z.string().url().optional(),
  LICENSE_PUBLIC_KEY_PEM: z.string().optional(),
  LICENSE_OFFLINE_GRACE_DAYS: z.coerce.number().int().min(0).max(90).default(7),
  LICENSE_EXPIRY_MODE: z.enum(["read_only", "grace_full", "locked"]).default("read_only"),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  cachedEnv = envSchema.parse({
    NODE_ENV: process.env.NODE_ENV,
    AUTH_SECRET: process.env.AUTH_SECRET ?? (process.env.NODE_ENV === "test" ? "test-secret-key-with-at-least-32-characters!" : undefined),
    DATABASE_TYPE: process.env.DATABASE_TYPE,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    CLINIC_TIMEZONE: process.env.CLINIC_TIMEZONE,
    LOG_LEVEL: process.env.LOG_LEVEL,
    MONGODB_URI: process.env.MONGODB_URI || undefined,
    SQLSERVER_SERVER: process.env.SQLSERVER_SERVER,
    SQLSERVER_TRUST_SERVER_CERTIFICATE: process.env.SQLSERVER_TRUST_SERVER_CERTIFICATE,
    SQLSERVER_HOST: process.env.SQLSERVER_HOST,
    SQLSERVER_PORT: process.env.SQLSERVER_PORT || undefined,
    SQLSERVER_INSTANCE: process.env.SQLSERVER_INSTANCE || undefined,
    SQLSERVER_DATABASE: process.env.SQLSERVER_DATABASE,
    SQLSERVER_USER: process.env.SQLSERVER_USER || undefined,
    SQLSERVER_PASSWORD: process.env.SQLSERVER_PASSWORD || undefined,
    SQLSERVER_ENCRYPT: process.env.SQLSERVER_ENCRYPT,
    SQLSERVER_TRUST_SERVER_CERT: process.env.SQLSERVER_TRUST_SERVER_CERT,
    CLINIC_ADMIN_PATIENT_ACCESS: process.env.CLINIC_ADMIN_PATIENT_ACCESS,
    UPLOAD_STORAGE_ROOT: process.env.UPLOAD_STORAGE_ROOT,
    UPLOAD_MAX_BYTES: process.env.UPLOAD_MAX_BYTES,
    UPLOAD_ALLOW_PDF: process.env.UPLOAD_ALLOW_PDF,
    LICENSE_SERVICE_URL: process.env.LICENSE_SERVICE_URL || undefined,
    LICENSE_PUBLIC_KEY_PEM: process.env.LICENSE_PUBLIC_KEY_PEM || undefined,
    LICENSE_OFFLINE_GRACE_DAYS: process.env.LICENSE_OFFLINE_GRACE_DAYS,
    LICENSE_EXPIRY_MODE: process.env.LICENSE_EXPIRY_MODE,
  });
  return cachedEnv;
}

/** Convenience accessor preserving backwards compatibility with legacy imports. */
export const env = new Proxy({} as AppEnv, {
  get(_target, prop: string) {
    return getEnv()[prop as keyof AppEnv];
  },
});
