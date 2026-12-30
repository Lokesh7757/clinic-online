import { describe, expect, it } from "vitest";
import {
  computeFefoAllocation,
  confirmDispensingSchema,
  createReturnSchema,
  derivePrescriptionDispensingStatus,
  validateBatchAllocations,
  type FefoBatchCandidate,
} from "./sql-service";

const sampleBatches: FefoBatchCandidate[] = [
  {
    batchId: "3",
    batchNumber: "A103",
    expiryDate: "2028-06-30",
    availableQuantity: 15,
    purchaseRatePaise: 500,
    sellingPricePaise: 800,
    isActive: true,
  },
  {
    batchId: "1",
    batchNumber: "A101",
    expiryDate: "2027-03-30",
    availableQuantity: 8,
    purchaseRatePaise: 450,
    sellingPricePaise: 750,
    isActive: true,
  },
  {
    batchId: "2",
    batchNumber: "A102",
    expiryDate: "2027-09-30",
    availableQuantity: 20,
    purchaseRatePaise: 480,
    sellingPricePaise: 800,
    isActive: true,
  },
  {
    batchId: "4",
    batchNumber: "EXPIRED",
    expiryDate: "2025-01-01",
    availableQuantity: 50,
    purchaseRatePaise: 300,
    sellingPricePaise: 500,
    isActive: true,
  },
  {
    batchId: "5",
    batchNumber: "INACTIVE",
    expiryDate: "2029-01-01",
    availableQuantity: 50,
    purchaseRatePaise: 300,
    sellingPricePaise: 500,
    isActive: false,
  },
  {
    batchId: "6",
    batchNumber: "EMPTY",
    expiryDate: "2029-01-01",
    availableQuantity: 0,
    purchaseRatePaise: 300,
    sellingPricePaise: 500,
    isActive: true,
  },
];

describe("FEFO batch allocation", () => {
  it("allocates across multiple batches earliest expiry first and ignores expired/inactive/zero stock", () => {
    const result = computeFefoAllocation(sampleBatches, 20, "2026-12-30");
    expect(result.shortfallQuantity).toBe(0);
    expect(result.allocatedQuantity).toBe(20);
    expect(result.allocations.map((a) => ({ batchNumber: a.batchNumber, qty: a.quantity }))).toEqual([
      { batchNumber: "A101", qty: 8 },
      { batchNumber: "A102", qty: 12 },
    ]);
  });

  it("reports shortfall when total eligible stock is insufficient", () => {
    const result = computeFefoAllocation(sampleBatches, 100, "2026-12-30");
    expect(result.allocatedQuantity).toBe(43);
    expect(result.shortfallQuantity).toBe(57);
  });
});

describe("batch allocation validation", () => {
  const batchMap = new Map(sampleBatches.map((b) => [b.batchId, b]));

  it("accepts valid multi-batch allocation summing to requested quantity", () => {
    expect(() =>
      validateBatchAllocations(
        20,
        [
          { batchId: "1", quantity: 8 },
          { batchId: "2", quantity: 12 },
        ],
        batchMap,
        "2026-12-30",
      ),
    ).not.toThrow();
  });

  it("rejects expired batch", () => {
    expect(() =>
      validateBatchAllocations(5, [{ batchId: "4", quantity: 5 }], batchMap, "2026-12-30"),
    ).toThrow(/expired/i);
  });

  it("rejects inactive batch", () => {
    expect(() =>
      validateBatchAllocations(5, [{ batchId: "5", quantity: 5 }], batchMap, "2026-12-30"),
    ).toThrow(/inactive/i);
  });

  it("rejects allocation exceeding available batch stock", () => {
    expect(() =>
      validateBatchAllocations(10, [{ batchId: "1", quantity: 10 }], batchMap, "2026-12-30"),
    ).toThrow(/insufficient stock/i);
  });

  it("rejects allocation sum mismatch", () => {
    expect(() =>
      validateBatchAllocations(10, [{ batchId: "2", quantity: 8 }], batchMap, "2026-12-30"),
    ).toThrow(/must equal/i);
  });
});

describe("prescription dispensing status derivation", () => {
  it("derives CANCELLED, PENDING, PARTIALLY_DISPENSED, and FULLY_DISPENSED accurately", () => {
    expect(derivePrescriptionDispensingStatus("CANCELLED", [])).toBe("CANCELLED");
    expect(
      derivePrescriptionDispensingStatus("FINALIZED", [{ prescribedQuantity: 10, dispensedQuantity: 0 }]),
    ).toBe("PENDING");
    expect(
      derivePrescriptionDispensingStatus("FINALIZED", [{ prescribedQuantity: 10, dispensedQuantity: 6 }]),
    ).toBe("PARTIALLY_DISPENSED");
    expect(
      derivePrescriptionDispensingStatus("FINALIZED", [{ prescribedQuantity: 10, dispensedQuantity: 10 }]),
    ).toBe("FULLY_DISPENSED");
  });
});

describe("dispensing schemas", () => {
  it("validates confirm dispensing payload", () => {
    const parsed = confirmDispensingSchema.parse({
      prescriptionId: "100",
      idempotencyKey: "idem-123",
      items: [
        {
          prescriptionItemId: "200",
          quantityToDispense: 10,
          allocations: [{ batchId: "1", quantity: 10 }],
        },
      ],
    });
    expect(parsed.items).toHaveLength(1);
  });

  it("rejects return request with too-short reason", () => {
    expect(() =>
      createReturnSchema.parse({
        dispensingId: "1",
        returnReason: "no",
        items: [
          {
            dispensingItemId: "10",
            batchId: "2",
            returnQuantity: 1,
            disposition: "QUARANTINE",
          },
        ],
      }),
    ).toThrow();
  });
});
