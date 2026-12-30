/**
 * Exact monetary arithmetic in integer paise to avoid floating-point errors.
 * Converts to/from DECIMAL(18, 2) currency numbers only at database/API boundaries.
 */
export function rupeesToPaise(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError("Monetary amount must be a non-negative finite number.");
  }
  const paise = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError("Monetary amount exceeds safe integer paise range.");
  }
  return paise;
}

export function paiseToRupees(paise: number): number {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError("Paise value must be a safe integer.");
  }
  return Number((paise / 100).toFixed(2));
}

export interface InvoiceLineInput {
  quantity: number;
  unitPrice: number;
}

export interface CalculatedInvoiceTotals {
  consultationFee: number;
  medicineAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  outstandingAmount: number;
  lineTotals: number[];
}

export function calculateInvoiceTotals(
  consultationFee: number,
  medicineLines: InvoiceLineInput[],
  discountAmount = 0,
  taxAmount = 0,
  paidAmount = 0,
): CalculatedInvoiceTotals {
  const consultationPaise = rupeesToPaise(consultationFee);
  const discountPaise = rupeesToPaise(discountAmount);
  const taxPaise = rupeesToPaise(taxAmount);
  const paidPaise = rupeesToPaise(paidAmount);

  let medicinePaise = 0;
  const lineTotals = medicineLines.map((line) => {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new RangeError("Line quantity must be greater than zero.");
    }
    const unitPaise = rupeesToPaise(line.unitPrice);
    const linePaise = Math.round((line.quantity * unitPaise + Number.EPSILON));
    if (!Number.isSafeInteger(linePaise)) {
      throw new RangeError("Line total exceeds safe integer range.");
    }
    medicinePaise += linePaise;
    return paiseToRupees(linePaise);
  });

  const grossPaise = consultationPaise + medicinePaise + taxPaise;
  if (discountPaise > grossPaise) {
    throw new RangeError("Discount cannot exceed gross invoice amount.");
  }
  const totalPaise = grossPaise - discountPaise;
  if (paidPaise > totalPaise) {
    throw new RangeError("Paid amount cannot exceed invoice total.");
  }
  const outstandingPaise = totalPaise - paidPaise;

  return {
    consultationFee: paiseToRupees(consultationPaise),
    medicineAmount: paiseToRupees(medicinePaise),
    discountAmount: paiseToRupees(discountPaise),
    taxAmount: paiseToRupees(taxPaise),
    totalAmount: paiseToRupees(totalPaise),
    outstandingAmount: paiseToRupees(outstandingPaise),
    lineTotals,
  };
}

export function clinicBusinessDateKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
