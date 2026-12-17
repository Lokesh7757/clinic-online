/** Monetary amounts are integer paise. Reject unsafe values before persistence. */
export function assertPaise(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Money must be a non-negative safe integer number of paise.");
  return value;
}

export function calculateLineTotalPaise(quantity: number, unitPricePaise: number): number {
  if (!Number.isSafeInteger(quantity) || quantity < 0) throw new RangeError("Quantity must be a non-negative integer.");
  return assertPaise(quantity * assertPaise(unitPricePaise));
}
