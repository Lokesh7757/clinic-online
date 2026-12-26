import { describe, expect, it, vi } from "vitest";
import {
  LANGUAGE_CONFIG,
  SUPPORTED_LANGUAGE_CODES,
  isSupportedLanguageCode,
} from "@/modules/localization/config/languages";
import {
  createPrescriptionTemplateSchema,
  createTranslationSchema,
  updateLanguageSettingsSchema,
} from "@/modules/localization/schemas";
import {
  assertCanManageTemplate,
  assertClinicAdmin,
  assertLanguageEnabledForNewPrescription,
  type Phase3Dependencies,
} from "@/modules/localization/services/phase3-services";
import { buildImmutablePrescriptionSnapshot } from "@/modules/localization/services/snapshot-service";
import {
  hasDuplicateTranslationKey,
  mealTimingToTranslationKey,
  resolveTranslations,
  tLabel,
} from "@/modules/localization/services/translation-service";
import type {
  PrescriptionTemplateRecord,
  TranslationEntryRecord,
} from "@/modules/localization/types";
import type { AuthenticatedActor } from "@/types/phase1";

const doctorA: AuthenticatedActor = {
  id: "11111111-1111-4111-8111-111111111111",
  clinicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  email: "dr.a@clinic.local",
  fullName: "Dr. A",
  role: "DOCTOR",
  status: "ACTIVE",
};

const doctorB: AuthenticatedActor = {
  ...doctorA,
  id: "22222222-2222-4222-8222-222222222222",
  email: "dr.b@clinic.local",
  fullName: "Dr. B",
};

const adminUser: AuthenticatedActor = {
  ...doctorA,
  id: "33333333-3333-4333-8333-333333333333",
  email: "admin@clinic.local",
  fullName: "Admin",
  role: "CLINIC_ADMIN",
};

describe("Phase 3 Language Configuration", () => {
  it("supports en, hi, mr, kn with English as the sole default", () => {
    expect(SUPPORTED_LANGUAGE_CODES).toEqual(["en", "hi", "mr", "kn"]);
    expect(LANGUAGE_CONFIG.en.isDefault).toBe(true);
    expect(LANGUAGE_CONFIG.hi.isDefault).toBe(false);
    expect(LANGUAGE_CONFIG.mr.isDefault).toBe(false);
    expect(LANGUAGE_CONFIG.kn.isDefault).toBe(false);
    expect(isSupportedLanguageCode("mr")).toBe(true);
    expect(isSupportedLanguageCode("fr")).toBe(false);
  });

  it("prevents disabling English in language settings validation", () => {
    const parsed = updateLanguageSettingsSchema.safeParse({
      languages: [{ languageCode: "en", isEnabled: false }],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("Phase 3 Translation Resolution & Fallback", () => {
  it("resolves clinic overrides and falls back to English for missing keys", () => {
    const entries: TranslationEntryRecord[] = [
      {
        id: "t1",
        clinicId: doctorA.clinicId,
        keyName: "prescription.title",
        category: "prescription",
        description: "Title",
        isClinicalTerm: false,
        isRequired: true,
        languageCode: "hi",
        translatedText: "चिकित्सक पर्चा",
        needsMedicalReview: false,
        isActive: true,
        version: 2,
        updatedBy: adminUser.id,
        updatedAt: new Date(),
      },
    ];

    const bundle = resolveTranslations("hi", entries, false);
    expect(bundle.translations["prescription.title"]).toBe("चिकित्सक पर्चा");
    expect(bundle.usedEnglishFallback).toBe(true);
    expect(bundle.missingKeys).toContain("patient.label");
    expect(bundle.translations["patient.label"]).toBe("Patient");
  });

  it("never returns raw translation keys from tLabel", () => {
    expect(tLabel({}, "nonexistent.custom.key", "Fallback")).toBe("Fallback");
    expect(tLabel({}, "nonexistent.custom.key")).toBe("");
    expect(mealTimingToTranslationKey("AFTER_FOOD")).toBe("meal.after_food");
  });

  it("detects duplicate translation keys case-insensitively per language", () => {
    const existing: TranslationEntryRecord[] = [
      {
        id: "t1",
        clinicId: doctorA.clinicId,
        keyName: "prescription.title",
        category: "prescription",
        description: "Title",
        isClinicalTerm: false,
        isRequired: true,
        languageCode: "mr",
        translatedText: "प्रिस्क्रिप्शन",
        needsMedicalReview: true,
        isActive: true,
        version: 1,
        updatedBy: adminUser.id,
        updatedAt: new Date(),
      },
    ];
    expect(hasDuplicateTranslationKey(existing, "Prescription.Title", "mr")).toBe(true);
    expect(hasDuplicateTranslationKey(existing, "prescription.title", "kn")).toBe(false);
  });

  it("validates translation schema and rejects empty values", () => {
    expect(
      createTranslationSchema.safeParse({
        keyName: "prescription.custom_note",
        category: "notes",
        description: "Custom note label",
        languageCode: "kn",
        translatedText: "   ",
      }).success,
    ).toBe(false);
  });
});

describe("Phase 3 Templates & Authorization", () => {
  it("validates template payload and enforces doctor vs clinic ownership", () => {
    const valid = createPrescriptionTemplateSchema.safeParse({
      templateName: "Fever Follow-up",
      category: "FEVER",
      languageCode: "en",
      scope: "DOCTOR",
      items: [],
    });
    expect(valid.success).toBe(true);

    const docTemplate: PrescriptionTemplateRecord = {
      id: "tpl-1",
      clinicId: doctorA.clinicId,
      templateName: "Dr A Fever",
      category: "FEVER",
      description: null,
      languageCode: "en",
      scope: "DOCTOR",
      ownerDoctorId: doctorA.id,
      defaultClinicalInstructions: null,
      defaultFollowUpInstructions: null,
      version: 1,
      isActive: true,
      createdBy: doctorA.id,
      updatedBy: doctorA.id,
      createdAt: new Date(),
      updatedAt: new Date(),
      items: [],
    };

    expect(() => assertCanManageTemplate(doctorA, docTemplate)).not.toThrow();
    expect(() => assertCanManageTemplate(adminUser, docTemplate)).not.toThrow();
    expect(() => assertCanManageTemplate(doctorB, docTemplate)).toThrow();
    expect(() => assertClinicAdmin(doctorA)).toThrow();
    expect(() => assertClinicAdmin(adminUser)).not.toThrow();
  });

  it("rejects disabled non-English languages for new prescriptions", async () => {
    const mockDeps = {
      localizationRepo: {
        getLanguageSettings: vi.fn().mockResolvedValue([
          {
            clinicId: doctorA.clinicId,
            languageCode: "kn",
            isEnabled: false,
            isDefault: false,
            updatedBy: adminUser.id,
            updatedAt: new Date(),
          },
        ]),
      },
    } as unknown as Phase3Dependencies;

    await expect(
      assertLanguageEnabledForNewPrescription(mockDeps, doctorA.clinicId, "kn"),
    ).rejects.toThrow(/disabled/i);

    await expect(
      assertLanguageEnabledForNewPrescription(mockDeps, doctorA.clinicId, "en"),
    ).resolves.toBeUndefined();
  });
});

describe("Phase 3 Immutable Prescription Snapshots", () => {
  it("preserves original translations and branding after later mutations", () => {
    const initialTranslations: TranslationEntryRecord[] = [
      {
        id: "t1",
        clinicId: doctorA.clinicId,
        keyName: "prescription.title",
        category: "prescription",
        description: "Title",
        isClinicalTerm: false,
        isRequired: true,
        languageCode: "mr",
        translatedText: "मूळ प्रिस्क्रिप्शन",
        needsMedicalReview: false,
        isActive: true,
        version: 1,
        updatedBy: adminUser.id,
        updatedAt: new Date(),
      },
    ];

    const snapshot = buildImmutablePrescriptionSnapshot({
      id: "snap-1",
      clinicId: doctorA.clinicId,
      prescriptionId: "rx-1",
      languageCode: "mr",
      clinicTranslations: initialTranslations,
      patient: {
        patientId: "p-1",
        fullName: "Test Patient",
        identifier: "PAT-001",
        ageYears: 34,
        gender: "F",
      },
      doctor: {
        doctorId: doctorA.id,
        displayName: "Dr. A",
        qualifications: "MBBS",
        registrationNumber: "MMC-0001",
      },
      clinicSettings: {
        clinicId: doctorA.clinicId,
        clinicDisplayName: "Original Clinic Name",
        clinicAddress: "Nashik",
        clinicPhone: "0253-000000",
        clinicEmail: null,
        clinicRegistrationDetails: null,
        logoStorageKey: null,
        logoMimeType: null,
        logoWidth: null,
        logoHeight: null,
        headerText: "Original Header",
        footerText: "Original Footer",
        doctorDisplayName: "Dr. A",
        doctorQualifications: "MBBS",
        doctorRegistrationNumber: "MMC-0001",
        signatureStorageKey: null,
        printConfig: {
          paperSize: "A4",
          marginTopMm: 12,
          marginRightMm: 12,
          marginBottomMm: 12,
          marginLeftMm: 12,
          showLogo: true,
          showVitals: true,
          showDiagnosis: true,
          showTokenNumber: true,
          showDoctorSignature: true,
          showFooter: true,
          fontSizePt: 10,
        },
        updatedBy: adminUser.id,
        updatedAt: new Date(),
      },
      clinical: {
        diagnosisReference: "Viral fever",
        generalInstructions: "Rest and hydration",
        followUpDate: "2026-12-30",
        tokenNumber: 5,
        vitalsSummary: "BP 120/80, Pulse 76",
      },
      createdBy: doctorA.id,
    });

    // Mutate source array after snapshot creation
    initialTranslations[0].translatedText = "बदललेले शीर्षक";

    expect(snapshot.languageCode).toBe("mr");
    expect(snapshot.translations["prescription.title"]).toBe("मूळ प्रिस्क्रिप्शन");
    expect(snapshot.clinicBrandingSnapshot.clinicDisplayName).toBe("Original Clinic Name");
    expect(snapshot.doctorSnapshot.qualifications).toBe("MBBS");
  });
});
