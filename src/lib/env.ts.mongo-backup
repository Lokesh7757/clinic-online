import { z } from "zod";
import { DEFAULT_CLINIC_TIMEZONE } from "@/lib/constants";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must contain at least 32 characters"),
  MONGODB_URI: z.string().refine((uri) => uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"), "MONGODB_URI must use MongoDB's mongodb:// or mongodb+srv:// scheme"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  CLINIC_TIMEZONE: z.string().default(DEFAULT_CLINIC_TIMEZONE).refine((timezone) => {
    try { new Intl.DateTimeFormat("en", { timeZone: timezone }); return true; } catch { return false; }
  }, "CLINIC_TIMEZONE must be a valid IANA timezone"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export const env = envSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  AUTH_SECRET: process.env.AUTH_SECRET,
  MONGODB_URI: process.env.MONGODB_URI,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  CLINIC_TIMEZONE: process.env.CLINIC_TIMEZONE,
  LOG_LEVEL: process.env.LOG_LEVEL,
});
