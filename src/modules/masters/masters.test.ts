import { describe, expect, it } from "vitest";
import {
  diseaseSchema,
  isMasterCategory,
  medicineSchema,
  orderedRefSchema,
  symptomSchema,
  toggleStatusSchema,
  validateMasterPayload,
} from "./sql-service";

describe("Masters category & validation", () => {
  it("recognizes valid master categories and rejects unknown ones", () => {
    expect(isMasterCategory("medicines")).toBe(true);
    expect(isMasterCategory("diseases")).toBe(true);
    expect(isMasterCategory("symptoms")).toBe(true);
    expect(isMasterCategory("dosages")).toBe(true);
    expect(isMasterCategory("frequencies")).toBe(true);
    expect(isMasterCategory("routes")).toBe(true);
    expect(isMasterCategory("food-instructions")).toBe(true);
    expect(isMasterCategory("patients")).toBe(false);
    expect(isMasterCategory("DROP TABLE")).toBe(false);
  });

  it("validates medicine payloads without stock fields", () => {
    const med = medicineSchema.parse({
      name: "Paracetamol 500mg",
      genericName: "Acetaminophen",
      brandName: "Crocin",
      category: "Tablet",
      strength: "500 mg",
      form: "Tablet",
      defaultRoute: "Oral",
    });
    expect(med.name).toBe("Paracetamol 500mg");
    expect(med.genericName).toBe("Acetaminophen");
    expect(() => medicineSchema.parse({ name: "   " })).toThrow();
  });

  it("validates diseases with optional ICD codes", () => {
    const d1 = diseaseSchema.parse({ name: "Viral Fever" });
    expect(d1.icdCode).toBeNull();
    const d2 = diseaseSchema.parse({ name: "Hypertension", icdCode: "I10" });
    expect(d2.icdCode).toBe("I10");
  });

  it("validates symptoms and ordered reference masters", () => {
    expect(symptomSchema.parse({ name: "Cough" }).name).toBe("Cough");
    const freq = orderedRefSchema.parse({ name: "Twice daily", displayOrder: "2" });
    expect(freq.displayOrder).toBe(2);
    expect(() => orderedRefSchema.parse({ name: "Daily", displayOrder: -1 })).toThrow();
  });

  it("routes validateMasterPayload and toggleStatusSchema cleanly", () => {
    const res = validateMasterPayload("routes", { name: "Oral", displayOrder: 1 });
    expect(res.name).toBe("Oral");
    expect(toggleStatusSchema.parse({ active: false }).active).toBe(false);
    expect(() => toggleStatusSchema.parse({ active: "yes" })).toThrow();
  });
});
