import { z } from "zod";
import type { PatientGender } from "./types";

export const PATIENT_GENDERS = ["FEMALE", "MALE", "OTHER", "UNKNOWN"] as const;
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const PATIENT_STATUS_FILTERS = ["active", "archived", "all"] as const;
export const PATIENT_SORT_FIELDS = ["createdAt", "name", "patientNumber", "updatedAt"] as const;
export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export const CLINIC_TIMEZONE = "Asia/Kolkata";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizePhone(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  return hasPlus ? `+${digits}` : digits;
}

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^\+?\d+$/.test(value);
}

export function isValidCalendarDate(value: string): boolean {
  if (!DATE_ONLY_REGEX.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

export function isValidPastOrTodayDate(value: string, today: Date = new Date()): boolean {
  if (!isValidCalendarDate(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const candidate = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr)));
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  return candidate.getTime() <= todayUtc.getTime();
}

export function calculateAgeYears(
  dateOfBirth: string | Date | null | undefined,
  today: Date = new Date(),
): number | null {
  if (!dateOfBirth) return null;

  let year: number;
  let month: number;
  let day: number;

  if (typeof dateOfBirth === "string") {
    if (!DATE_ONLY_REGEX.test(dateOfBirth)) return null;
    const parts = dateOfBirth.split("-").map(Number);
    year = parts[0] ?? 0;
    month = parts[1] ?? 0;
    day = parts[2] ?? 0;
  } else {
    if (Number.isNaN(dateOfBirth.getTime())) return null;
    year = dateOfBirth.getUTCFullYear();
    month = dateOfBirth.getUTCMonth() + 1;
    day = dateOfBirth.getUTCDate();
  }

  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();

  let age = todayYear - year;
  if (todayMonth < month || (todayMonth === month && todayDay < day)) {
    age -= 1;
  }

  return age >= 0 && age <= 150 ? age : null;
}

export function formatPatientNumber(sequenceValue: bigint | number | string): string {
  const numeric = String(sequenceValue).replace(/\D/g, "");
  if (!numeric) {
    throw new RangeError("Invalid patient sequence value.");
  }
  const padded = numeric.length < 6 ? numeric.padStart(6, "0") : numeric;
  return `PAT-${padded}`;
}

export function formatFullName(firstName: string, lastName?: string | null): string {
  return [firstName.trim(), lastName?.trim() ?? ""].filter(Boolean).join(" ");
}

export function formatGenderLabel(gender: PatientGender | string | null | undefined): string {
  switch (gender) {
    case "FEMALE":
      return "Female";
    case "MALE":
      return "Male";
    case "OTHER":
      return "Other";
    default:
      return "Unknown";
  }
}

export function isValidBigIntId(value: string): boolean {
  return /^\d{1,19}$/.test(value) && value !== "0" && BigInt(value) > BigInt(0);
}

/**
 * Prevents spreadsheet formula injection (CWE-1236) in CSV cells.
 * Any value starting with =, +, -, @, tab, or CR is prefixed with a single quote.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

const optionalTrimmedString = (max: number, label: string) =>
  z
    .string()
    .max(max, `${label} must be at most ${max} characters.`)
    .optional()
    .nullable()
    .transform((val) => normalizeOptionalText(val));

const optionalPhoneSchema = z
  .string()
  .max(32, "Mobile number must be at most 32 characters.")
  .optional()
  .nullable()
  .refine(
    (val) => {
      if (typeof val !== "string") return true;
      const trimmed = val.trim();
      if (!trimmed) return true;
      const normalized = normalizePhone(trimmed);
      return normalized !== null && isValidPhone(normalized);
    },
    {
      message: "Enter a valid mobile number (7 to 15 digits, optional leading +).",
    },
  )
  .transform((val) => normalizePhone(val));

const optionalDateOfBirthSchema = z
  .string()
  .optional()
  .nullable()
  .transform((val) => normalizeOptionalText(val))
  .refine((val) => val === null || isValidPastOrTodayDate(val), {
    message: "Date of birth must be a valid date (YYYY-MM-DD) and cannot be in the future.",
  });

const optionalFilterDateSchema = z
  .string()
  .optional()
  .nullable()
  .transform((val) => normalizeOptionalText(val))
  .refine((val) => val === null || isValidCalendarDate(val), {
    message: "Filter date must be a valid YYYY-MM-DD date.",
  });

const optionalEmailSchema = z
  .string()
  .max(254, "Email must be at most 254 characters.")
  .optional()
  .nullable()
  .transform((val) => {
    const cleaned = normalizeOptionalText(val);
    return cleaned ? cleaned.toLowerCase() : null;
  })
  .refine((val) => val === null || z.string().email().safeParse(val).success, {
    message: "Enter a valid email address.",
  });

const optionalBloodGroupSchema = z
  .union([z.enum(BLOOD_GROUPS), z.literal(""), z.null()])
  .optional()
  .transform((val) => (val ? val : null));

export const patientBaseSchema = z.object({
  firstName: z
    .string()
    .transform(normalizeWhitespace)
    .refine((val) => val.length >= 1, "First name is required.")
    .refine((val) => val.length <= 100, "First name must be at most 100 characters."),
  lastName: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (typeof val === "string" ? normalizeOptionalText(normalizeWhitespace(val)) : null))
    .refine((val) => val === null || val.length <= 100, "Last name must be at most 100 characters."),
  dateOfBirth: optionalDateOfBirthSchema,
  gender: z.enum(PATIENT_GENDERS).default("UNKNOWN"),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  address: optionalTrimmedString(500, "Address"),
  bloodGroup: optionalBloodGroupSchema,
  emergencyContact: optionalTrimmedString(150, "Emergency contact"),
  allergies: optionalTrimmedString(4000, "Allergies"),
  notes: optionalTrimmedString(8000, "Relevant medical history"),
});

export const patientCreateSchema = patientBaseSchema;

export const patientUpdateSchema = patientBaseSchema.extend({
  expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
});

export const patientListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((val) => (val ? val.trim().slice(0, 100) : "")),
  status: z.enum(PATIENT_STATUS_FILTERS).default("active"),
  gender: z
    .union([z.enum(PATIENT_GENDERS), z.literal("")])
    .optional()
    .transform((val) => (val ? val : undefined)),
  bloodGroup: z
    .union([z.enum(BLOOD_GROUPS), z.literal("")])
    .optional()
    .transform((val) => (val ? val : undefined)),
  registeredFrom: optionalFilterDateSchema,
  registeredTo: optionalFilterDateSchema,
  sortBy: z.enum(PATIENT_SORT_FIELDS).default("createdAt"),
  sortDir: z.enum(SORT_DIRECTIONS).default("desc"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const duplicateCheckSchema = z.object({
  firstName: z
    .string()
    .optional()
    .transform((val) => (val ? normalizeWhitespace(val).slice(0, 100) : "")),
  lastName: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (typeof val === "string" ? normalizeOptionalText(normalizeWhitespace(val))?.slice(0, 100) ?? null : null)),
  phone: optionalPhoneSchema,
  dateOfBirth: optionalDateOfBirthSchema,
  excludePatientId: z
    .string()
    .optional()
    .refine((val) => val === undefined || isValidBigIntId(val), "Invalid patient ID."),
});

export type PatientInput = z.infer<typeof patientBaseSchema>;
export type PatientUpdateInput = z.infer<typeof patientUpdateSchema>;
export type PatientListQuery = z.infer<typeof patientListQuerySchema>;
export type DuplicateCheckInput = z.infer<typeof duplicateCheckSchema>;
