import { describe, expect, it, vi } from "vitest";
import {
  admissionCreateSchema,
  dischargeCreateSchema,
  marRecordSchema,
  medicineOrderCreateSchema,
} from "@/modules/ipd/schemas";
import {
  buildDailyBedChargeKey,
  calculateIpdChargeLineTotal,
  calculateIpdStayDays,
  canTransitionAdmissionStatus,
  expandOrderScheduleDates,
  generateAdmissionNumber,
  validateMandatoryDischargeFields,
  validateMarReason,
} from "@/modules/ipd/services/ipd-rules";
import {
  recordAdministrationService,
  type IpdServiceDependencies,
} from "@/modules/ipd/services/ipd-services";
import type { AuthenticatedActor } from "@/types/phase1";

const doctorA: AuthenticatedActor = {
  id: "11111111-1111-4111-8111-111111111111",
  clinicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "DOCTOR",
  status: "ACTIVE",
  email: "dr.a@clinic.local",
  fullName: "Dr. A",
};

describe("Phase 4 IPD Admissions & Lifecycle Rules", () => {
  it("generates deterministic zero-padded admission numbers", () => {
    expect(generateAdmissionNumber(2026, 1)).toBe("IPD-2026-00001");
    expect(generateAdmissionNumber(2026, 142)).toBe("IPD-2026-00142");
  });

  it("enforces valid admission status transitions", () => {
    expect(canTransitionAdmissionStatus("ADMITTED", "UNDER_TREATMENT")).toBe(true);
    expect(canTransitionAdmissionStatus("UNDER_TREATMENT", "DISCHARGED")).toBe(true);
    expect(canTransitionAdmissionStatus("DISCHARGED", "UNDER_TREATMENT")).toBe(false);
    expect(canTransitionAdmissionStatus("CANCELLED", "ADMITTED")).toBe(false);
  });

  it("validates admission creation payload", () => {
    const valid = admissionCreateSchema.safeParse({
      patientId: "11111111-1111-4111-8111-111111111111",
      wardId: "22222222-2222-4222-8222-222222222222",
      bedId: "33333333-3333-4333-8333-333333333333",
      admissionType: "EMERGENCY",
      admissionReason: "High grade fever with dehydration",
    });
    expect(valid.success).toBe(true);
  });

  it("computes stay duration cleanly with minimum 1 day", () => {
    const start = new Date("2026-12-20T10:00:00Z");
    const sameDay = new Date("2026-12-20T14:00:00Z");
    const threeDays = new Date("2026-12-23T10:00:00Z");
    expect(calculateIpdStayDays(start, sameDay)).toBe(1);
    expect(calculateIpdStayDays(start, threeDays)).toBe(3);
  });
});

describe("Phase 4 IPD Medicine Orders & MAR", () => {
  it("expands explicit daily schedules accurately without inventing PRN times", () => {
    const start = new Date("2026-12-20T00:00:00Z");
    const end = new Date("2026-12-21T23:59:59Z");

    const bid = expandOrderScheduleDates({
      frequencyType: "BID",
      scheduledTimes: ["08:00", "20:00"],
      startAt: start,
      endAt: end,
      windowEnd: end,
    });
    expect(bid).toHaveLength(4);

    const every6h = expandOrderScheduleDates({
      frequencyType: "EVERY_N_HOURS",
      scheduledTimes: [],
      intervalHours: 6,
      startAt: new Date("2026-12-20T00:00:00Z"),
      endAt: new Date("2026-12-20T18:00:00Z"),
      windowEnd: end,
    });
    expect(every6h).toHaveLength(4);

    const prn = expandOrderScheduleDates({
      frequencyType: "PRN",
      scheduledTimes: [],
      startAt: start,
      windowEnd: end,
    });
    expect(prn).toHaveLength(0);

    const once = expandOrderScheduleDates({
      frequencyType: "ONCE",
      scheduledTimes: [],
      startAt: start,
      windowEnd: end,
    });
    expect(once).toHaveLength(1);
  });

  it("requires explicit reason for MISSED, HELD, and REFUSED doses", () => {
    expect(validateMarReason("MISSED", "")).not.toBeNull();
    expect(validateMarReason("HELD", "BP low")).toBeNull();
    expect(validateMarReason("REFUSED", "na")).not.toBeNull();
    expect(validateMarReason("ADMINISTERED", null)).toBeNull();

    const rejected = marRecordSchema.safeParse({
      scheduledAt: "2026-12-20T08:00:00Z",
      doseAdministered: "500 mg",
      route: "ORAL",
      status: "MISSED",
      reason: "",
    });
    expect(rejected.success).toBe(false);
  });

  it("validates medicine order schema", () => {
    const ok = medicineOrderCreateSchema.safeParse({
      medicineId: "11111111-1111-4111-8111-111111111111",
      medicineNameSnapshot: "Paracetamol",
      dosageFormSnapshot: "TABLET",
      dose: "500 mg",
      route: "ORAL",
      frequencyType: "TID",
      scheduledTimes: ["08:00", "14:00", "20:00"],
    });
    expect(ok.success).toBe(true);
  });

  it("blocks administration of discontinued medicine orders", async () => {
    const mockDeps = {
      ipdRepo: {
        findMedicineOrderById: vi.fn().mockResolvedValue({
          id: "ord-1",
          clinicId: doctorA.clinicId,
          admissionId: "adm-1",
          patientId: "pat-1",
          status: "DISCONTINUED",
        }),
      },
    } as unknown as IpdServiceDependencies;

    await expect(
      recordAdministrationService(mockDeps, doctorA, "ord-1", {
        scheduledAt: "2026-12-20T08:00:00Z",
        doseAdministered: "500 mg",
        route: "ORAL",
        status: "ADMINISTERED",
      }),
    ).rejects.toThrow(/discontinued/i);
  });
});

describe("Phase 4 IPD Billing & Discharge Validation", () => {
  it("computes charge line totals with exact integer-paise arithmetic", () => {
    expect(calculateIpdChargeLineTotal(3, 1250.5, 50.25)).toBe(3701.25);
    expect(() => calculateIpdChargeLineTotal(1, 100, 150)).toThrow(/exceed/i);
  });

  it("creates deterministic daily bed charge idempotency keys", () => {
    expect(buildDailyBedChargeKey("adm-1", "2026-12-26")).toBe("BED:adm-1:2026-12-26");
  });

  it("validates mandatory discharge summary fields", () => {
    expect(
      validateMandatoryDischargeFields({ finalDiagnosis: "A", summaryText: "Short" }),
    ).not.toBeNull();
    expect(
      validateMandatoryDischargeFields({
        finalDiagnosis: "Acute gastroenteritis",
        summaryText: "Patient stabilized with IV fluids and oral rehydration.",
      }),
    ).toBeNull();
    expect(
      dischargeCreateSchema.safeParse({
        dischargeStatus: "RECOVERED",
        finalDiagnosis: "Fever",
        summaryText: "Too short",
      }).success,
    ).toBe(false);
  });
});
