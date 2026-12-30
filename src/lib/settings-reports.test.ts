import { describe, expect, it } from "vitest";
import { csvCell, formatInrFromPaise } from "@/lib/format";
import { hasPermission, resolvePermissionsForRoles } from "@/lib/rbac";
import { resolveReportDateRange } from "@/modules/reports/date-range";
import {
  billingSectionSchema,
  clinicSectionSchema,
  inventorySectionSchema,
  opdSectionSchema,
  validateSettingsSection,
} from "@/modules/settings/sql-service";

describe("CLINIC-104 settings validation and reports helpers", () => {
  it("validates clinic, opd, inventory, and billing settings sections", () => {
    const clinic = clinicSectionSchema.parse({
      clinicName: "Care OPD Clinic",
      doctorName: "Dr. Meera Joshi",
      email: "desk@careopd.in",
    });
    expect(clinic.clinicName).toBe("Care OPD Clinic");
    expect(clinic.dateFormat).toBe("DD/MM/YYYY");

    expect(() =>
      validateSettingsSection("clinic", {
        clinicName: "A",
        doctorName: "Dr",
        email: "not-an-email",
      }),
    ).toThrow();

    const opd = opdSectionSchema.parse({
      defaultConsultationFeePaise: 50000,
      followUpFeePaise: 25000,
      followUpValidityDays: 7,
    });
    expect(opd.dailyTokenResetEnabled).toBe(true);

    const inv = inventorySectionSchema.parse({
      defaultLowStockThreshold: 15,
      expiryAlertDays: 45,
      defaultMedicineUnit: "Strip",
    });
    expect(inv.expiryAlertDays).toBe(45);

    const bill = billingSectionSchema.parse({
      maxDiscountPercent: 25,
      defaultTaxPercent: 0,
    });
    expect(bill.discountEnabled).toBe(true);
    expect(() => billingSectionSchema.parse({ maxDiscountPercent: 150, defaultTaxPercent: 0 })).toThrow();
  });

  it("resolves report date presets and rejects invalid custom ranges", () => {
    const fixedNow = new Date("2026-12-30T04:00:00Z");

    expect(resolveReportDateRange("today", null, null, fixedNow)).toEqual({
      preset: "today",
      from: "2026-12-30",
      to: "2026-12-30",
    });

    expect(resolveReportDateRange("yesterday", null, null, fixedNow)).toEqual({
      preset: "yesterday",
      from: "2026-12-29",
      to: "2026-12-29",
    });

    expect(resolveReportDateRange("this_month", null, null, fixedNow)).toEqual({
      preset: "this_month",
      from: "2026-12-01",
      to: "2026-12-30",
    });

    expect(resolveReportDateRange("previous_month", null, null, fixedNow)).toEqual({
      preset: "previous_month",
      from: "2026-11-01",
      to: "2026-11-30",
    });

    expect(resolveReportDateRange("custom", "2026-12-01", "2026-12-15", fixedNow)).toEqual({
      preset: "custom",
      from: "2026-12-01",
      to: "2026-12-15",
    });

    expect(() => resolveReportDateRange("custom", "2026-12-20", "2026-12-10", fixedNow)).toThrow();
    expect(() => resolveReportDateRange("custom", "invalid", "2026-12-10", fixedNow)).toThrow();
  });

  it("sanitizes CSV cells against formula injection and formats INR paise", () => {
    expect(csvCell("=CMD|' /C calc'!A0")).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(csvCell("Normal, Text")).toBe('"Normal, Text"');
    expect(formatInrFromPaise(50000)).toContain("500");
  });

  it("enforces RBAC on settings and reports access", () => {
    const receptionist = {
      active: true,
      roles: ["RECEPTIONIST"] as const,
      permissions: resolvePermissionsForRoles(["RECEPTIONIST"]),
    };
    const admin = {
      active: true,
      roles: ["SUPER_ADMIN"] as const,
      permissions: resolvePermissionsForRoles(["SUPER_ADMIN"]),
    };

    expect(hasPermission({ ...receptionist, roles: [...receptionist.roles] }, "settings.manage")).toBe(false);
    expect(hasPermission({ ...receptionist, roles: [...receptionist.roles] }, "users.manage")).toBe(false);
    expect(hasPermission({ ...receptionist, roles: [...receptionist.roles] }, "consultations.view")).toBe(false);
    expect(hasPermission({ ...admin, roles: [...admin.roles] }, "settings.manage")).toBe(true);
    expect(hasPermission({ ...admin, roles: [...admin.roles] }, "users.manage")).toBe(true);
  });
});
