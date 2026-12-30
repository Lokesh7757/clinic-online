import { paiseToRupees, rupeesToPaise } from "@/lib/money-decimal";
import type {
  AdmissionStatus,
  IpdChargeRecord,
  IpdDischargeSummaryRecord,
  MarStatus,
  OrderFrequencyType,
} from "@/modules/ipd/types";

const ACTIVE_ADMISSION_STATUSES: ReadonlySet<AdmissionStatus> = new Set([
  "ADMITTED",
  "UNDER_TREATMENT",
  "READY_FOR_DISCHARGE",
]);

export function isActiveAdmissionStatus(status: AdmissionStatus): boolean {
  return ACTIVE_ADMISSION_STATUSES.has(status);
}

/**
 * Formats a deterministic, clinic-unique IPD admission number.
 */
export function generateAdmissionNumber(
  businessYear: number,
  sequence: number,
  prefix = "IPD",
): string {
  const padded = String(Math.max(1, Math.floor(sequence))).padStart(5, "0");
  return `${prefix}-${businessYear}-${padded}`;
}

export function canTransitionAdmissionStatus(
  from: AdmissionStatus,
  to: AdmissionStatus,
): boolean {
  if (from === to) return true;
  if (from === "DISCHARGED" || from === "CANCELLED") return false;
  if (from === "ADMITTED") {
    return ["UNDER_TREATMENT", "READY_FOR_DISCHARGE", "DISCHARGED", "CANCELLED"].includes(to);
  }
  if (from === "UNDER_TREATMENT") {
    return ["READY_FOR_DISCHARGE", "DISCHARGED", "CANCELLED"].includes(to);
  }
  if (from === "READY_FOR_DISCHARGE") {
    return ["UNDER_TREATMENT", "DISCHARGED", "CANCELLED"].includes(to);
  }
  return false;
}

/**
 * Requires an explicit reason for MISSED, HELD, or REFUSED doses.
 */
export function validateMarReason(status: MarStatus, reason?: string | null): string | null {
  if (["MISSED", "HELD", "REFUSED"].includes(status)) {
    if (!reason || reason.trim().length < 3) {
      return `A reason (minimum 3 characters) is required when marking a dose as ${status}.`;
    }
  }
  return null;
}

/**
 * Expands a medicine order's explicit scheduled times over a date window (UTC dates).
 * Never invents arbitrary clock times for PRN orders or frequencies lacking explicit times.
 */
export function expandOrderScheduleDates(params: {
  frequencyType: OrderFrequencyType;
  scheduledTimes: string[];
  intervalHours?: number | null;
  startAt: Date;
  endAt?: Date | null;
  windowEnd: Date;
}): Date[] {
  const { frequencyType, scheduledTimes, intervalHours, startAt, endAt, windowEnd } = params;
  const limit = endAt && endAt < windowEnd ? endAt : windowEnd;

  if (frequencyType === "PRN") return [];
  if (frequencyType === "ONCE") return [new Date(startAt)];

  if (frequencyType === "EVERY_N_HOURS") {
    const hrs = intervalHours && intervalHours > 0 ? intervalHours : 0;
    if (hrs === 0) return [];
    const results: Date[] = [];
    let cursor = new Date(startAt);
    while (cursor <= limit && results.length < 200) {
      results.push(new Date(cursor));
      cursor = new Date(cursor.getTime() + hrs * 60 * 60 * 1000);
    }
    return results;
  }

  if (scheduledTimes.length === 0) return [];

  const results: Date[] = [];
  const startDay = new Date(
    Date.UTC(startAt.getUTCFullYear(), startAt.getUTCMonth(), startAt.getUTCDate()),
  );
  const endDay = new Date(
    Date.UTC(limit.getUTCFullYear(), limit.getUTCMonth(), limit.getUTCDate()),
  );

  for (
    let day = new Date(startDay);
    day <= endDay && results.length < 200;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    for (const hhmm of scheduledTimes) {
      const [hStr, mStr] = hhmm.split(":");
      const h = Number(hStr);
      const m = Number(mStr);
      if (Number.isNaN(h) || Number.isNaN(m)) continue;
      const slot = new Date(
        Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m, 0),
      );
      if (slot >= startAt && slot <= limit) {
        results.push(slot);
      }
    }
  }

  return results.sort((a, b) => a.getTime() - b.getTime());
}

/**
 * Deterministic idempotency key preventing duplicate daily bed charges.
 */
export function buildDailyBedChargeKey(admissionId: string, chargeDate: string): string {
  return `BED:${admissionId}:${chargeDate}`;
}

export function calculateIpdStayDays(admittedAt: Date, dischargedAt?: Date | null): number {
  const end = dischargedAt ?? new Date();
  const diffMs = Math.max(0, end.getTime() - admittedAt.getTime());
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Computes exact IPD line total using integer-paise arithmetic.
 */
export function calculateIpdChargeLineTotal(
  quantity: number,
  unitPriceRupees: number,
  discountRupees: number,
): number {
  const unitPaise = rupeesToPaise(unitPriceRupees);
  const discountPaise = rupeesToPaise(discountRupees);
  const grossPaise = Math.round(quantity * unitPaise);
  if (discountPaise > grossPaise) {
    throw new Error("Discount cannot exceed gross charge amount.");
  }
  return paiseToRupees(grossPaise - discountPaise);
}

export function sumIpdChargesPaise(charges: Pick<IpdChargeRecord, "lineTotal">[]): number {
  return charges.reduce((acc, c) => acc + rupeesToPaise(c.lineTotal), 0);
}

export function validateMandatoryDischargeFields(
  input: Pick<IpdDischargeSummaryRecord, "finalDiagnosis" | "summaryText">,
): string | null {
  if (!input.finalDiagnosis || input.finalDiagnosis.trim().length < 2) {
    return "Final diagnosis is required before discharging the patient.";
  }
  if (!input.summaryText || input.summaryText.trim().length < 10) {
    return "A discharge summary (minimum 10 characters) is required before discharge.";
  }
  return null;
}
