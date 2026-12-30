import { describe, expect, it } from "vitest";
import {
  cashClosingSchema,
  computeAdvancedInvoiceTotals,
  computeCashClosingSummary,
  csvCell,
  refundSchema,
  voidWithReasonSchema,
} from "./advanced-sql-service";

describe("advanced billing helpers", () => {
  it("computes invoice subtotal, clamped discount, tax, adjustment, and grand total", () => {
    const res = computeAdvancedInvoiceTotals(
      [
        { quantity: 2, unitPricePaise: 50000 }, // 1000.00
        { quantity: 1, unitPricePaise: 25000 }, // 250.00
      ],
      10000, // 100.00 discount
      5000, // 50.00 tax
      -2000, // -20.00 rounding adj
    );
    expect(res.subtotalPaise).toBe(125000);
    expect(res.discountPaise).toBe(10000);
    expect(res.taxPaise).toBe(5000);
    expect(res.adjustmentPaise).toBe(-2000);
    expect(res.totalPaise).toBe(118000);
  });

  it("computes daily cash closing expected cash and variance", () => {
    const res = computeCashClosingSummary({
      openingCashPaise: 200000,
      cashCollectedPaise: 450000,
      cashRefundsPaise: 30000,
      cashExpensesPaise: 20000,
      actualCashPaise: 595000,
    });
    expect(res.expectedCashPaise).toBe(600000);
    expect(res.variancePaise).toBe(-5000); // ₹50 shortage
  });

  it("neutralizes formula injection in CSV export cells", () => {
    expect(csvCell("=CMD|' /C calc'!A0")).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(csvCell('Patient "A"')).toBe('"Patient ""A"""');
  });
});

describe("advanced billing schemas", () => {
  it("validates refund and mandatory void reasons", () => {
    expect(() =>
      refundSchema.parse({ amountPaise: 1000, method: "CASH", reason: "ok" }),
    ).toThrow();
    expect(
      refundSchema.parse({ amountPaise: 1000, method: "UPI", reason: "Overcharged consultation" }),
    ).toMatchObject({ amountPaise: 1000, method: "UPI" });

    expect(() => voidWithReasonSchema.parse({ reason: "x" })).toThrow();
    expect(voidWithReasonSchema.parse({ reason: "Duplicate invoice entry" }).reason).toBe(
      "Duplicate invoice entry",
    );
  });

  it("validates daily cash closing payload", () => {
    const parsed = cashClosingSchema.parse({
      closingDate: "2026-12-30",
      openingCashPaise: 100000,
      actualCashPaise: 250000,
      varianceReason: "Minor rounding",
    });
    expect(parsed.closingDate).toBe("2026-12-30");
  });
});
