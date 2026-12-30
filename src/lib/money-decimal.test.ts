import { describe, expect, it } from "vitest";
import {
  calculateInvoiceTotals,
  clinicBusinessDateKey,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/money-decimal";

describe("Phase 2 exact decimal billing math & business date", () => {
  it("avoids floating-point drift when summing currency amounts", () => {
    expect(paiseToRupees(rupeesToPaise(0.1) + rupeesToPaise(0.2))).toBe(0.3);
  });

  it("calculates invoice totals with consultation fee, medicine lines, discount, and partial payment", () => {
    const totals = calculateInvoiceTotals(
      500,
      [
        { quantity: 10, unitPrice: 12.5 },
        { quantity: 1, unitPrice: 74.99 },
      ],
      25,
      0,
      300,
    );
    expect(totals.consultationFee).toBe(500);
    expect(totals.medicineAmount).toBe(199.99);
    expect(totals.discountAmount).toBe(25);
    expect(totals.totalAmount).toBe(674.99);
    expect(totals.outstandingAmount).toBe(374.99);
    expect(totals.lineTotals).toEqual([125, 74.99]);
  });

  it("rejects discounts exceeding gross amount and payments exceeding total", () => {
    expect(() => calculateInvoiceTotals(100, [], 150, 0, 0)).toThrow(/Discount cannot exceed/i);
    expect(() => calculateInvoiceTotals(100, [], 0, 0, 120)).toThrow(/Paid amount cannot exceed/i);
  });

  it("computes business date in Asia/Kolkata timezone", () => {
    // 2026-12-25 20:00 UTC == 2026-12-26 01:30 IST
    expect(clinicBusinessDateKey(new Date("2026-12-25T20:00:00.000Z"), "Asia/Kolkata")).toBe(
      "2026-12-26",
    );
  });
});
