import { describe, expect, it } from "vitest";
import {
  computeInvoiceTotals,
  createInvoiceSchema,
  deriveInvoiceStatus,
  recordPaymentSchema,
  voidInvoiceSchema,
} from "@/modules/billing/sql-service";
import { calculateBmi } from "@/modules/consultation/sql-service";
import {
  createVisitSchema,
  getClinicTodayDateKey,
  isAllowedVisitTransition,
} from "@/modules/opd/sql-service";
import { hasPermission, resolvePermissionsForRoles, type AuthorizedUserContext } from "@/lib/rbac";

function actor(role: AuthorizedUserContext["roles"][number]): AuthorizedUserContext {
  return {
    id: "1",
    active: true,
    roles: [role],
    permissions: resolvePermissionsForRoles([role]),
  };
}

describe("CLINIC-103 cross-module integration contracts", () => {
  it("validates OPD visit creation and daily date key format", () => {
    const today = getClinicTodayDateKey(new Date("2026-12-30T03:30:00Z"));
    expect(today).toBe("2026-12-30");

    const parsed = createVisitSchema.parse({ patientId: "42", reason: "  Fever  " });
    expect(parsed.patientId).toBe("42");
    expect(parsed.reason).toBe("Fever");
    expect(() => createVisitSchema.parse({ patientId: "abc" })).toThrow();
  });

  it("enforces OPD queue lifecycle transitions matching consultation sync", () => {
    expect(isAllowedVisitTransition("WAITING", "IN_CONSULTATION")).toBe(true);
    expect(isAllowedVisitTransition("IN_CONSULTATION", "COMPLETED")).toBe(true);
    expect(isAllowedVisitTransition("WAITING", "COMPLETED")).toBe(true);
    expect(isAllowedVisitTransition("WAITING", "CANCELLED")).toBe(true);
    expect(isAllowedVisitTransition("COMPLETED", "IN_CONSULTATION")).toBe(false);
    expect(isAllowedVisitTransition("CANCELLED", "WAITING")).toBe(false);
    expect(isAllowedVisitTransition("WAITING", "WAITING")).toBe(false);
  });

  it("computes BMI accurately for consultation vitals integration", () => {
    const normal = calculateBmi(170, 68);
    expect(normal.bmi).toBe(23.5);
    expect(normal.category).toBe("Normal");

    const invalid = calculateBmi(0, 68);
    expect(invalid.bmi).toBeNull();
    expect(invalid.category).toBeNull();
  });

  it("preserves CLINIC-101 billing total, discount clamping, status, and idempotency rules", () => {
    const totals = computeInvoiceTotals(
      [
        { quantity: 1, unitPricePaise: 50000 },
        { quantity: 2, unitPricePaise: 15000 },
      ],
      10000,
      5000,
      0,
    );
    expect(totals.subtotalPaise).toBe(80000);
    expect(totals.discountPaise).toBe(10000);
    expect(totals.taxPaise).toBe(5000);
    expect(totals.totalPaise).toBe(75000);

    const clamped = computeInvoiceTotals([{ quantity: 1, unitPricePaise: 20000 }], 99999, 0, 0);
    expect(clamped.discountPaise).toBe(20000);
    expect(clamped.totalPaise).toBe(0);

    expect(deriveInvoiceStatus(75000, 0, null)).toBe("UNPAID");
    expect(deriveInvoiceStatus(75000, 25000, null)).toBe("PARTIAL");
    expect(deriveInvoiceStatus(75000, 75000, null)).toBe("PAID");
    expect(deriveInvoiceStatus(75000, 25000, "2026-12-30T05:00:00Z")).toBe("VOIDED");

    const payment = recordPaymentSchema.parse({
      amountPaise: 25000,
      method: "UPI",
      idempotencyKey: "pay-visit-42-1",
    });
    expect(payment.idempotencyKey).toBe("pay-visit-42-1");

    expect(() => voidInvoiceSchema.parse({ reason: "x" })).toThrow();
    expect(voidInvoiceSchema.parse({ reason: "Duplicate entry" }).reason).toBe("Duplicate entry");

    const inv = createInvoiceSchema.parse({
      patientId: "10",
      visitId: "42",
      items: [{ description: "OPD Consultation", quantity: 1, unitPricePaise: 50000 }],
      discountPaise: 0,
      taxPaise: 0,
      adjustmentPaise: 0,
    });
    expect(inv.visitId).toBe("42");
  });

  it("enforces CLINIC-102 RBAC boundaries across integrated end-to-end OPD roles", () => {
    const receptionist = actor("RECEPTIONIST");
    const doctor = actor("DOCTOR");
    const pharmacist = actor("PHARMACIST");
    const accountant = actor("ACCOUNTANT");

    // Workflow A/B: Receptionist registers patient, manages queue, collects payment
    expect(hasPermission(receptionist, "patients.create")).toBe(true);
    expect(hasPermission(receptionist, "opd.manage")).toBe(true);
    expect(hasPermission(receptionist, "billing.create")).toBe(true);
    expect(hasPermission(receptionist, "billing.payment")).toBe(true);
    expect(hasPermission(receptionist, "consultations.manage")).toBe(false);
    expect(hasPermission(receptionist, "prescriptions.manage")).toBe(false);
    expect(hasPermission(receptionist, "dispensing.create")).toBe(false);
    expect(hasPermission(receptionist, "billing.void")).toBe(false);

    // Consultation & Prescription: Doctor only (plus SUPER_ADMIN)
    expect(hasPermission(doctor, "consultations.manage")).toBe(true);
    expect(hasPermission(doctor, "prescriptions.manage")).toBe(true);
    expect(hasPermission(doctor, "dispensing.create")).toBe(false);
    expect(hasPermission(doctor, "billing.refund")).toBe(false);

    // Workflow C: Pharmacist dispenses & adjusts inventory
    expect(hasPermission(pharmacist, "prescriptions.view")).toBe(true);
    expect(hasPermission(pharmacist, "dispensing.create")).toBe(true);
    expect(hasPermission(pharmacist, "inventory.adjust")).toBe(true);
    expect(hasPermission(pharmacist, "prescriptions.manage")).toBe(false);
    expect(hasPermission(pharmacist, "billing.void")).toBe(false);

    // Workflow D: Accountant handles refunds, voids, cash closing
    expect(hasPermission(accountant, "billing.refund")).toBe(true);
    expect(hasPermission(accountant, "billing.void")).toBe(true);
    expect(hasPermission(accountant, "billing.cash_close")).toBe(true);
    expect(hasPermission(accountant, "consultations.manage")).toBe(false);
    expect(hasPermission(accountant, "dispensing.create")).toBe(false);
  });
});
