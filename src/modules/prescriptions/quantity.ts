const NON_CALCULABLE_FREQ_REGEX = /as needed|sos|prn|as directed|variable|taper/i;

/**
 * Suggests a prescribed quantity only when dosage, frequency, and duration are
 * unambiguous numeric values. Returns null for PRN/SOS/variable/tapering regimens.
 */
export function suggestPrescriptionQuantity(
  dosage: string | null | undefined,
  frequency: string | null | undefined,
  duration: string | null | undefined,
): number | null {
  if (!dosage || !frequency || !duration) return null;
  if (NON_CALCULABLE_FREQ_REGEX.test(frequency) || NON_CALCULABLE_FREQ_REGEX.test(dosage)) {
    return null;
  }

  const doseMatch = dosage.trim().match(/^(\d+(?:\.\d+)?)\s*(?:tab|tablet|cap|capsule)/i);
  if (!doseMatch) return null;
  const dosePerTake = Number(doseMatch[1]);
  if (!Number.isFinite(dosePerTake) || dosePerTake <= 0) return null;

  let perDay: number | null = null;
  if (/once daily|\bod\b/i.test(frequency)) perDay = 1;
  else if (/twice daily|\bbd\b|every 12/i.test(frequency)) perDay = 2;
  else if (/three times|\btds\b|every 8/i.test(frequency)) perDay = 3;
  else if (/four times|\bqid\b|every 6/i.test(frequency)) perDay = 4;
  else if (/bedtime|\bhs\b/i.test(frequency)) perDay = 1;
  if (perDay === null) return null;

  const daysMatch = duration.trim().match(/^(\d+)\s*(?:d|day|days)?$/i);
  if (!daysMatch) return null;
  const days = Number(daysMatch[1]);
  if (!Number.isFinite(days) || days <= 0 || days > 365) return null;

  return Math.ceil(dosePerTake * perDay * days);
}
