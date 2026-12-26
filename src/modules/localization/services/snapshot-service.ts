import { DEFAULT_PRINT_CONFIG } from "@/modules/localization/config/languages";
import { resolveTranslations } from "@/modules/localization/services/translation-service";
import type {
  ClinicPrescriptionSettings,
  PrescriptionLocalizationSnapshot,
  SupportedLanguageCode,
  TranslationEntryRecord,
} from "@/modules/localization/types";

export interface BuildSnapshotInput {
  id: string;
  clinicId: string;
  prescriptionId: string;
  languageCode: SupportedLanguageCode;
  clinicTranslations: TranslationEntryRecord[];
  patient: {
    patientId: string;
    fullName: string;
    identifier: string;
    ageYears: number | null;
    gender: string | null;
  };
  doctor: {
    doctorId: string;
    displayName: string;
    qualifications: string | null;
    registrationNumber: string | null;
  };
  clinicSettings: ClinicPrescriptionSettings | null;
  clinical: {
    diagnosisReference: string | null;
    generalInstructions: string | null;
    followUpDate: string | null;
    tokenNumber: number | null;
    vitalsSummary: string | null;
  };
  templateId?: string | null;
  templateVersion?: number | null;
  createdBy: string;
  now?: Date;
}

/**
 * Produces an immutable snapshot captured at prescription finalization time.
 * Once stored, historical prescriptions render strictly from this snapshot so
 * later edits to translations, templates, clinic branding, or doctor profiles
 * cannot alter past medical documents.
 */
export function buildImmutablePrescriptionSnapshot(
  input: BuildSnapshotInput,
): PrescriptionLocalizationSnapshot {
  const bundle = resolveTranslations(input.languageCode, input.clinicTranslations, true);

  return {
    id: input.id,
    clinicId: input.clinicId,
    prescriptionId: input.prescriptionId,
    languageCode: input.languageCode,
    translations: { ...bundle.translations },
    patientSnapshot: { ...input.patient },
    doctorSnapshot: {
      doctorId: input.doctor.doctorId,
      displayName:
        input.clinicSettings?.doctorDisplayName?.trim() || input.doctor.displayName,
      qualifications:
        input.clinicSettings?.doctorQualifications?.trim() ||
        input.doctor.qualifications ||
        null,
      registrationNumber:
        input.clinicSettings?.doctorRegistrationNumber?.trim() ||
        input.doctor.registrationNumber ||
        null,
    },
    clinicBrandingSnapshot: {
      clinicDisplayName: input.clinicSettings?.clinicDisplayName ?? "Clinic",
      clinicAddress: input.clinicSettings?.clinicAddress ?? null,
      clinicPhone: input.clinicSettings?.clinicPhone ?? null,
      clinicEmail: input.clinicSettings?.clinicEmail ?? null,
      clinicRegistrationDetails:
        input.clinicSettings?.clinicRegistrationDetails ?? null,
      headerText: input.clinicSettings?.headerText ?? null,
      footerText: input.clinicSettings?.footerText ?? null,
      logoStorageKey: input.clinicSettings?.logoStorageKey ?? null,
      signatureStorageKey: input.clinicSettings?.signatureStorageKey ?? null,
      printConfig: input.clinicSettings?.printConfig
        ? { ...input.clinicSettings.printConfig }
        : { ...DEFAULT_PRINT_CONFIG },
    },
    clinicalSnapshot: { ...input.clinical },
    templateId: input.templateId ?? null,
    templateVersion: input.templateVersion ?? null,
    missingTranslationKeys: [...bundle.missingKeys],
    snapshotCreatedAt: input.now ?? new Date(),
    createdBy: input.createdBy,
  };
}
