import { describe, expect, it } from "vitest";
import {
  amendPrescriptionSchema,
  cancelPrescriptionSchema,
  prescriptionItemInputSchema,
  savePrescriptionSchema,
  suggestPrescriptionQuantity,
} from "./sql-service";

describe("Prescription quantity helper", () => {
  it("calculates unambiguous tablet/capsule quantities", () => {
    expect(suggestPrescriptionQuantity("1 tablet", "Twice daily", "5 days")).toBe(10);
    expect(suggestPrescriptionQuantity("1 capsule", "Three times daily", "7 days")).toBe(21);
    expect(suggestPrescriptionQuantity("0.5 tablet", "Once daily", "10 days")).toBe(5);
  });

  it("returns null for PRN, SOS, as-directed, variable, or tapering regimens", () => {
    expect(suggestPrescriptionQuantity("1 tablet", "As needed", "5 days")).toBeNull();
    expect(suggestPrescriptionQuantity("1 tablet", "SOS", "3 days")).toBeNull();
    expect(suggestPrescriptionQuantity("As directed by doctor", "Once daily", "5 days")).toBeNull();
    expect(suggestPrescriptionQuantity("1 tablet", "Tapering dose", "7 days")).toBeNull();
    expect(suggestPrescriptionQuantity("5 ml", "Twice daily", "5 days")).toBeNull();
  });
});

describe("Prescription validation schemas", () => {
  it("validates medicine rows with IN_HOUSE and EXTERNAL pharmacy types", () => {
    const inHouse = prescriptionItemInputSchema.parse({
      medicineNameSnapshot: "Paracetamol 500mg",
      quantity: 10,
      pharmacyType: "IN_HOUSE",
    });
    expect(inHouse.pharmacyType).toBe("IN_HOUSE");

    const external = prescriptionItemInputSchema.parse({
      medicineNameSnapshot: "Vitamin D3",
      quantity: 4,
      pharmacyType: "EXTERNAL",
    });
    expect(external.pharmacyType).toBe("EXTERNAL");

    expect(() =>
      prescriptionItemInputSchema.parse({
        medicineNameSnapshot: "Paracetamol",
        quantity: 0,
      }),
    ).toThrow();
  });

  it("validates save, cancel, and amend payloads", () => {
    const rx = savePrescriptionSchema.parse({
      visitId: "42",
      diagnosisSnapshot: "Viral Fever",
      items: [{ medicineNameSnapshot: "Paracetamol 500mg", quantity: 10 }],
    });
    expect(rx.visitId).toBe("42");
    expect(rx.items.length).toBe(1);

    expect(() => cancelPrescriptionSchema.parse({ reason: "x" })).toThrow();
    expect(cancelPrescriptionSchema.parse({ reason: "Patient allergic to drug" }).reason).toContain("allergic");

    expect(() => amendPrescriptionSchema.parse({ reason: "no" })).toThrow();
    expect(amendPrescriptionSchema.parse({ reason: "Updated follow-up advice after labs" }).reason).toContain("labs");
  });
});
