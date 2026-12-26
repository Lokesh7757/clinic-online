export type LogCategory =
  | "startup"
  | "database"
  | "auth"
  | "authorization"
  | "backup"
  | "restore"
  | "licensing"
  | "api_error"
  | "shutdown";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  category: LogCategory;
  correlationId: string;
  message: string;
  context?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|cookie|connectionstring|dsn|privatekey|activationkey|apikey|phone|mobile|aadhaar|pan|ssn|diagnosis|prescription|note|clinical)/i;

const SECRET_VALUE_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /(password|pwd)\s*=\s*[^;\s]+/gi, replacement: "$1=[REDACTED]" },
  { pattern: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: "Bearer [REDACTED]" },
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, replacement: "[REDACTED_PRIVATE_KEY]" },
  { pattern: /\b[6-9]\d{9}\b/g, replacement: "[REDACTED_PHONE]" },
];

export function sanitizeLogString(value: string): string {
  let result = value;
  for (const { pattern, replacement } of SECRET_VALUE_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result.slice(0, 1000);
}

export function sanitizeLogContext(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[MAX_DEPTH]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizeLogString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeLogString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogContext(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeLogContext(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

const LOG_LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface LogRotationPolicy {
  maxFileSizeMb: number;
  maxFiles: number;
  retentionDays: number;
}

export const DEFAULT_LOG_ROTATION_POLICY: LogRotationPolicy = {
  maxFileSizeMb: 20,
  maxFiles: 10,
  retentionDays: 30,
};

export function createCorrelationId(): string {
  return `cor_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const recentEntries: StructuredLogEntry[] = [];
const MAX_IN_MEMORY_ENTRIES = 200;

export function buildLogEntry(
  level: LogLevel,
  category: LogCategory,
  message: string,
  context?: Record<string, unknown>,
  correlationId?: string,
): StructuredLogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    category,
    correlationId: correlationId ?? createCorrelationId(),
    message: sanitizeLogString(message),
    context: context ? (sanitizeLogContext(context) as Record<string, unknown>) : undefined,
  };
}

export function writeStructuredLog(
  level: LogLevel,
  category: LogCategory,
  message: string,
  context?: Record<string, unknown>,
  correlationId?: string,
): StructuredLogEntry {
  const entry = buildLogEntry(level, category, message, context, correlationId);
  recentEntries.push(entry);
  if (recentEntries.length > MAX_IN_MEMORY_ENTRIES) {
    recentEntries.shift();
  }

  const configuredLevel = (process.env.LOG_LEVEL ?? "info") as LogLevel;
  const minWeight = LOG_LEVEL_WEIGHT[configuredLevel] ?? LOG_LEVEL_WEIGHT.info;
  if (LOG_LEVEL_WEIGHT[level] >= minWeight && process.env.NODE_ENV !== "test") {
    const line = JSON.stringify(entry);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.info(line);
  }
  return entry;
}

export function getRecentSanitizedLogs(limit = 50): StructuredLogEntry[] {
  return recentEntries.slice(-Math.max(1, Math.min(limit, MAX_IN_MEMORY_ENTRIES)));
}

export function clearInMemoryLogsForTest(): void {
  recentEntries.length = 0;
}
