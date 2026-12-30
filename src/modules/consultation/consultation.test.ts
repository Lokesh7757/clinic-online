import { describe, expect, it } from "vitest";
import {
  amendConsultationSchema,
  calculateBmi,
  saveConsultationSchema,
  vitalsInputSchema,
} from "./sql-service";

describe("BMI calculation", () => {
  it("calculates BMI and category accurately", () => {
    expect(calculateBmi(170, 68)).toEqual({ bmi: 23.5, category: "Normal" });
    expect(calculateBmi(175, 50)).toEqual({ bmi: 16.3, category: "Underweight" });
    expect(calculateBmi(170, 78)).toEqual({ bmi: 27, category: "Overweight" });
    expect(calculateBmi(165, 90)).toEqual({ bmi: 33.1, category: "Obese" });
  });

  it("returns null for missing or out-of-range measurements", () => {
    expect(calculateBmi(null, 68)).toEqual({ bmi: null, category: null });
    expect(calculateBmi(170, null)).toEqual({ bmi: null, category: null });
    expect(calculateBmi(10, 68)).toEqual({ bmi: null, category: null });
    expect(calculateBmi(170, 600)).toEqual({ bmi: null, category: null });
  });
});

describe("Vitals validation", () => {
  it("accepts complete and partial vitals drafts", () => {
    const partial = vitalsInputSchema.parse({
      systolicMmHg: "120",
      diastolicMmHg: "",
      pulseBpm: 76,
    });
    expect(partial.systolicMmHg).toBe(120);
    expect(partial.diastolicMmHg).toBeNull();
    expect(partial.pulseBpm).toBe(76);
  });

  it("rejects systolic <= diastolic and out-of-range values", () => {
    expect(() =>
      vitalsInputSchema.parse({ systolicMmHg: 80, diastolicMmHg: 120 }),
    ).toThrow();
    expect(() =>
      vitalsInputSchema.parse({ oxygenSaturation: 105 }),
    ).toThrow();
    expect(() =>
      vitalsInputSchema.parse({ temperatureC: 50 }),
    ).toThrow();
  });
});

describe("Consultation schemas", () => {
  it("parses draft consultation payloads cleanly", () => {
    const parsed = saveConsultationSchema.parse({
      status: "DRAFT",
      chiefComplaint: "Fever and headache",
      symptomDuration: "3 days",
      followUpDate: "2026-12-31",
      vitals: { heightCm: "170", weightKg: "65" },
    });
    expect(parsed.status).toBe("DRAFT");
    expect(parsed.followUpDate).toBe("2026-12-31");
    expect(parsed.vitals?.heightCm).toBe(170);
  });

  it("requires a meaningful reason for audited amendments", () => {
    expect(() =>
      amendConsultationSchema.parse({ reason: "fix" }),
    ).toThrow();
    const ok = amendConsultationSchema.parse({
      reason: "Corrected diagnosis after lab report review",
      diagnosis: "Viral fever",
    });
    expect(ok.diagnosis).toBe("Viral fever");
  });
});
