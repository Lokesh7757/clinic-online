import { describe, expect, it } from "vitest";
import { validateAttachmentBuffer } from "@/lib/storage/file-storage";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";
import type { AuthenticatedActor, PatientRecord } from "@/types/phase1";
import { calculateInvoiceTotals, rupeesToPaise } from "@/lib/money-decimal";
import { getLanguageMetadata } from "@/modules/localization/config/languages";

const clinicA = "clinic-a";
const doc1: AuthenticatedActor = {
  id: "doc-1",
  clinicId: clinicA,
  role: "DOCTOR",
  status: "ACTIVE",
  email: "doc1@clinic.local",
  fullName: "Dr. One",
};
const doc2: AuthenticatedActor = {
  id: "doc-2",
  clinicId: clinicA,
  role: "DOCTOR",
  status: "ACTIVE",
  email: "doc2@clinic.local",
  fullName: "Dr. Two",
};
const patientOfDoc1: Pick<PatientRecord, "clinicId" | "ownerDoctorId"> = {
  clinicId: clinicA,
  ownerDoctorId: "doc-1",
};

describe("Phase 6 — Cross-Module Authorization, Branding, Billing & Localization", () => {
  it("enforces server-side doctor-wise isolation across clinics and doctors", () => {
    expect(() =>
      assertCanAccessPatient(doc1, patientOfDoc1, "view_clinical", "full"),
    ).not.toThrow();
    expect(() =>
      assertCanAccessPatient(doc2, patientOfDoc1, "view_clinical", "full"),
    ).toThrow();
    expect(() =>
      assertCanAccessPatient(
        { ...doc1, clinicId: "clinic-b" },
        patientOfDoc1,
        "view_clinical",
        "full",
      ),
    ).toThrow();
  });

  it("validates branding image magic bytes and rejects disguised files or PDFs", () => {
    const fakePng = Buffer.from("%PDF-1.7 fake");
    expect(() =>
      validateAttachmentBuffer(fakePng, "image/png", {
        maxBytes: 2 * 1024 * 1024,
        allowPdf: false,
      }),
    ).toThrow();

    const realPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const ok = validateAttachmentBuffer(realPng, "image/png", {
      maxBytes: 2 * 1024 * 1024,
      allowPdf: false,
    });
    expect(ok.extension).toBe(".png");
  });

  it("computes exact integer-paise partial, full, and overpayment-safe billing totals", () => {
    expect(rupeesToPaise(150.5)).toBe(15050);

    const partial = calculateInvoiceTotals(
      300,
      [{ quantity: 2, unitPrice: 150.5 }],
      0,
      0,
      200,
    );
    expect(partial.totalAmount).toBe(601);
    expect(partial.outstandingAmount).toBe(401);

    expect(() =>
      calculateInvoiceTotals(300, [], 0, 0, 301),
    ).toThrow(/exceed invoice total/i);
  });

  it("provides offline-first local Indic font stacks for supported languages", () => {
    expect(getLanguageMetadata("hi").fontFamily).toContain("Noto Sans Devanagari");
    expect(getLanguageMetadata("mr").fontFamily).toContain("Noto Sans Devanagari");
    expect(getLanguageMetadata("kn").fontFamily).toContain("Noto Sans Kannada");
    expect(getLanguageMetadata("en").code).toBe("en");
  });
});
