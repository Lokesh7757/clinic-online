import { AppError } from "@/lib/errors";
import { CLINIC_TIMEZONE } from "@/modules/patients/schemas";

export const DATE_PRESETS = [
  "today",
  "yesterday",
  "last_7_days",
  "last_30_days",
  "this_month",
  "previous_month",
  "this_year",
  "custom",
] as const;

export type DatePreset = (typeof DATE_PRESETS)[number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatDateInClinicTz(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + delta));
  return dt.toISOString().slice(0, 10);
}

export interface ResolvedDateRange {
  preset: DatePreset;
  from: string;
  to: string;
}

export function resolveReportDateRange(
  presetParam?: string | null,
  fromParam?: string | null,
  toParam?: string | null,
  now: Date = new Date(),
): ResolvedDateRange {
  const today = formatDateInClinicTz(now);
  const preset = (DATE_PRESETS.includes(presetParam as DatePreset)
    ? presetParam
    : "last_30_days") as DatePreset;

  if (preset === "today") return { preset, from: today, to: today };
  if (preset === "yesterday") {
    const y = addDays(today, -1);
    return { preset, from: y, to: y };
  }
  if (preset === "last_7_days") return { preset, from: addDays(today, -6), to: today };
  if (preset === "last_30_days") return { preset, from: addDays(today, -29), to: today };

  const [year, month] = today.split("-").map(Number);
  if (preset === "this_month") {
    const from = `${year}-${String(month).padStart(2, "0")}-01`;
    return { preset, from, to: today };
  }
  if (preset === "previous_month") {
    const firstPrev = new Date(Date.UTC(year!, month! - 2, 1));
    const lastPrev = new Date(Date.UTC(year!, month! - 1, 0));
    return {
      preset,
      from: firstPrev.toISOString().slice(0, 10),
      to: lastPrev.toISOString().slice(0, 10),
    };
  }
  if (preset === "this_year") {
    return { preset, from: `${year}-01-01`, to: today };
  }

  const from = fromParam ?? "";
  const to = toParam ?? "";
  if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
    throw new AppError("Provide valid YYYY-MM-DD start and end dates.", "INVALID_DATE_RANGE", 400);
  }
  if (from > to) {
    throw new AppError("Start date cannot be after end date.", "INVALID_DATE_RANGE", 400);
  }
  return { preset: "custom", from, to };
}
