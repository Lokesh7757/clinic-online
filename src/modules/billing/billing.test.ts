import { describe, expect, it } from "vitest";
import { csvCell, toDateOnly, toIso } from "@/lib/format";
import {
  computeInvoiceTotals,
  createInvoiceSchema,
  deriveInvoiceStatus,
  formatInrFromPaise,
  listInvoicesQuerySchema,
  recordPaymentSchema,
  rupeesToPaise,
  voidInvoiceSchema,
} from "./sql-service";

describe("Billing helpers", () => {
  it("derives invoice statuses accurately", () => {
    expect(deriveInvoiceStatus(50000, 0, null)).toBe("UNPAID");
    expect(deriveInvoiceStatus(50000, 20000, null)).toBe("PARTIAL");
    expect(deriveInvoiceStatus(50000, 50000, null)).toBe("PAID");
    expect(deriveInvoiceStatus(0, 0, null)).toBe("PAID");
    expect(deriveInvoiceStatus(50000, 25000, "2026-12-29T10:00:00.000Z")).toBe("VOIDED");
  });

  it("converts INR rupees to integer paise cleanly", () => {
    expect(rupeesToPaise(500)).toBe(50000);
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0)).toBe(0);
    expect(() => rupeesToPaise(-1)).toThrow();
  });

  it("formats INR from integer paise", () => {
    expect(formatInrFromPaise(50000)).toContain("500");
    expect(formatInrFromPaise(12550)).toContain("125.50");
  });

  it("computes invoice subtotal, clamped discount, tax, and adjustment", () => {
    const res = computeInvoiceTotals(
      [
        { quantity: 2, unitPricePaise: 25000 },
        { quantity: 1, unitPricePaise: 10000 },
      ],
      15000,
      5000,
      -500,
    );
    expect(res.subtotalPaise).toBe(60000);
    expect(res.discountPaise).toBe(15000);
    expect(res.taxPaise).toBe(5000);
    expect(res.adjustmentPaise).toBe(-500);
    expect(res.totalPaise).toBe(49500);

    const clamped = computeInvoiceTotals([{ quantity: 1, unitPricePaise: 5000 }], 99999, 0, 0);
    expect(clamped.discountPaise).toBe(5000);
    expect(clamped.totalPaise).toBe(0);
  });
});

describe("Shared format utilities", () => {
  it("normalizes dates and neutralizes CSV formula injection", () => {
    expect(toDateOnly("2026-12-30T08:30:00.000Z")).toBe("2026-12-30");
    expect(toIso("2026-12-30T08:30:00.000Z")).toBe("2026-12-30T08:30:00.000Z");
    expect(csvCell("=SUM(A1:A5)")).toBe('"\'=SUM(A1:A5)"');
    expect(csvCell('Clinic "Desk"')).toBe('"Clinic ""Desk"""');
  });
});

describe("Billing schemas", () => {
  it("validates createInvoiceSchema with discount, tax, adjustment, and payment idempotency", () => {
    const parsed = createInvoiceSchema.parse({
      patientId: "12",
      visitId: "34",
      items: [{ description: "OPD Consultation", quantity: 1, unitPricePaise: 50000 }],
      discountPaise: 5000,
      taxPaise: 1000,
      adjustmentPaise: -200,
      notes: "Senior citizen discount",
      initialPayment: {
        amountPaise: 45800,
        method: "UPI",
        reference: "TXN123",
        idempotencyKey: "pay-idem-001",
      },
    });
    expect(parsed.patientId).toBe("12");
    expect(parsed.discountPaise).toBe(5000);
    expect(parsed.initialPayment?.idempotencyKey).toBe("pay-idem-001");
  });

  it("rejects empty line items, zero payments, and missing void reason", () => {
    expect(() =>
      createInvoiceSchema.parse({ patientId: "12", visitId: "34", items: [] }),
    ).toThrow();
    expect(() =>
      recordPaymentSchema.parse({ amountPaise: 0, method: "CASH" }),
    ).toThrow();
    expect(() => voidInvoiceSchema.parse({ reason: "no" })).toThrow();
    expect(voidInvoiceSchema.parse({ reason: "Duplicate invoice" }).reason).toBe("Duplicate invoice");
  });

  it("parses optional empty status filter cleanly under Zod v4", () => {
    const parsed = listInvoicesQuerySchema.parse({ search: "Ravi", status: "" });
    expect(parsed.search).toBe("Ravi");
    expect(parsed.status).toBeUndefined();
  });
});
