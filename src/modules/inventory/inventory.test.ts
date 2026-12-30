import { describe, expect, it } from "vitest";
import {
  classifyExpiryBucket,
  classifyStockStatus,
  computePurchaseTotals,
  csvCell,
  savePurchaseSchema,
  stockAdjustmentSchema,
  supplierSchema,
} from "./sql-service";

describe("inventory helpers", () => {
  it("classifies expiry buckets accurately", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    expect(classifyExpiryBucket("2026-05-30", now)).toBe("EXPIRED");
    expect(classifyExpiryBucket("2026-06-15", now)).toBe("EXPIRING_30");
    expect(classifyExpiryBucket("2026-07-15", now)).toBe("EXPIRING_60");
    expect(classifyExpiryBucket("2026-08-15", now)).toBe("EXPIRING_90");
    expect(classifyExpiryBucket("2027-01-01", now)).toBe("SAFE");
  });

  it("classifies stock status accurately", () => {
    expect(classifyStockStatus(0, 10)).toBe("OUT_OF_STOCK");
    expect(classifyStockStatus(5, 10)).toBe("LOW_STOCK");
    expect(classifyStockStatus(10, 10)).toBe("LOW_STOCK");
    expect(classifyStockStatus(11, 10)).toBe("IN_STOCK");
  });

  it("computes integer-paise purchase totals with free qty, discount, tax, and other charges", () => {
    const result = computePurchaseTotals(
      [
        {
          purchasedQuantity: 10,
          freeQuantity: 2,
          purchaseRatePaise: 1000, // ₹10.00
          discountPaise: 500, // ₹5.00
          taxRate: 12,
        },
      ],
      200, // ₹2.00 header discount
      300, // ₹3.00 other charges
    );

    expect(result.lines[0]?.receivedQuantity).toBe(12);
    // gross = 10000, net = 9500, tax = 1140, lineTotal = 10640
    expect(result.lines[0]?.taxAmountPaise).toBe(1140);
    expect(result.lines[0]?.lineTotalPaise).toBe(10640);
    expect(result.subtotalPaise).toBe(9500);
    expect(result.discountPaise).toBe(200);
    expect(result.taxPaise).toBe(1140);
    expect(result.otherChargesPaise).toBe(300);
    expect(result.grandTotalPaise).toBe(10740);
  });

  it("clamps purchase discount so subtotal cannot go negative", () => {
    const result = computePurchaseTotals(
      [
        {
          purchasedQuantity: 1,
          freeQuantity: 0,
          purchaseRatePaise: 500,
          discountPaise: 0,
          taxRate: 0,
        },
      ],
      99999,
      0,
    );
    expect(result.discountPaise).toBe(500);
    expect(result.grandTotalPaise).toBe(0);
  });

  it("escapes CSV cells and neutralizes formula injection", () => {
    expect(csvCell('Hello "World"')).toBe('"Hello ""World"""');
    expect(csvCell("=SUM(A1:A2)")).toBe('"\'=SUM(A1:A2)"');
    expect(csvCell("+123")).toBe('"\'+123"');
    expect(csvCell(null)).toBe('""');
  });
});

describe("inventory validation schemas", () => {
  it("validates supplier GSTIN, mobile, and email", () => {
    const valid = supplierSchema.parse({
      supplierName: "Apex Pharma Distributors",
      mobileNumber: "+91 9876543210",
      email: "Orders@ApexPharma.IN",
      gstin: "27abcde1234f1z5",
    });
    expect(valid.email).toBe("orders@apexpharma.in");
    expect(valid.gstin).toBe("27ABCDE1234F1Z5");

    expect(() =>
      supplierSchema.parse({
        supplierName: "Bad GST",
        gstin: "INVALID-GST",
      }),
    ).toThrow();
  });

  it("validates purchase draft payload", () => {
    const parsed = savePurchaseSchema.parse({
      supplierId: "1",
      purchaseDate: "2026-12-29",
      items: [
        {
          medicineId: "10",
          batchNumber: "B-2026-01",
          expiryDate: "2028-01-31",
          purchasedQuantity: 50,
          freeQuantity: 5,
          purchaseRatePaise: 2500,
          sellingPricePaise: 3200,
          taxRate: 12,
        },
      ],
    });
    expect(parsed.paymentStatus).toBe("PENDING");
    expect(parsed.items[0]?.freeQuantity).toBe(5);
  });

  it("rejects stock adjustment without a meaningful reason", () => {
    expect(() =>
      stockAdjustmentSchema.parse({
        medicineId: "1",
        batchId: "2",
        adjustmentType: "DAMAGED_WRITE_OFF",
        quantity: 3,
        reason: "no",
      }),
    ).toThrow();
  });
});
