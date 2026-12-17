import { describe, expect, it } from "vitest";
import Invoice from "@/models/Invoice";
import Patient from "@/models/Patient";
import Prescription from "@/models/Prescription";
import Visit from "@/models/Visit";

describe("MongoDB model contracts", () => {
  it("requires a patient number and first name", async () => {
    await expect(new Patient({}).validate()).rejects.toMatchObject({
      errors: expect.objectContaining({ patientNumber: expect.anything(), firstName: expect.anything() }),
    });
  });

  it("enforces the compound daily token index", () => {
    expect(Visit.schema.indexes()).toContainEqual([
      { visitDateKey: 1, tokenNumber: 1 },
      { unique: true },
    ]);
  });

  it("embeds prescription items and invoice line snapshots", () => {
    expect(Prescription.schema.path("items")).toBeDefined();
    expect(Invoice.schema.path("lines")).toBeDefined();
  });

  it("rejects fractional paise in an invoice", async () => {
    const invoice = new Invoice({
      invoiceNumber: "INV-TEST-1",
      patientId: "507f1f77bcf86cd799439011",
      subtotalPaise: 10.5,
      discountPaise: 0,
      taxPaise: 0,
      totalPaise: 10.5,
      lines: [{ description: "Consultation", quantity: 1, unitPricePaise: 10.5, lineTotalPaise: 10.5 }],
    });
    await expect(invoice.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({ subtotalPaise: expect.anything(), totalPaise: expect.anything() }),
    });
  });
});
