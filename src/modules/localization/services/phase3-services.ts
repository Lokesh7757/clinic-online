import { AppError } from "@/lib/errors";
import { DEFAULT_PRINT_CONFIG } from "@/modules/localization/config/languages";
import type {
  ClinicPrescriptionSettingsRepository,
  LocalizationRepository,
  PrescriptionSnapshotRepository,
  PrescriptionTemplateRepository,
} from "@/modules/localization/repositories/interfaces";
import {
  createPrescriptionTemplateSchema,
  createTranslationSchema,
  updateClinicPrescriptionSettingsSchema,
  updateLanguageSettingsSchema,
  updatePrescriptionTemplateSchema,
  updateTranslationSchema,
} from "@/modules/localization/schemas";
import { hasDuplicateTranslationKey } from "@/modules/localization/services/translation-service";
import type {
  ClinicLanguageSetting,
  ClinicPrescriptionSettings,
  PrescriptionTemplateRecord,
  SupportedLanguageCode,
  TranslationEntryRecord,
} from "@/modules/localization/types";
import type { AuthenticatedActor } from "@/types/phase1";

export interface Phase3Dependencies {
  localizationRepo: LocalizationRepository;
  templateRepo: PrescriptionTemplateRepository;
  settingsRepo: ClinicPrescriptionSettingsRepository;
  snapshotRepo: PrescriptionSnapshotRepository;
}

export function isClinicAdmin(actor: AuthenticatedActor): boolean {
  return actor.role === "CLINIC_ADMIN";
}

export function assertClinicAdmin(actor: AuthenticatedActor): void {
  if (!isClinicAdmin(actor)) {
    throw new AppError(
      "Only clinic administrators can modify this setting.",
      "FORBIDDEN",
      403,
    );
  }
}

export async function assertLanguageEnabledForNewPrescription(
  deps: Phase3Dependencies,
  clinicId: string,
  languageCode: SupportedLanguageCode,
): Promise<void> {
  if (languageCode === "en") return;
  const settings = await deps.localizationRepo.getLanguageSettings(clinicId);
  const found = settings.find((s) => s.languageCode === languageCode);
  if (found && !found.isEnabled) {
    throw new AppError(
      `Language '${languageCode}' is disabled for new prescriptions in this clinic.`,
      "LANGUAGE_DISABLED",
      400,
    );
  }
}

export async function updateClinicLanguageSettingsService(
  deps: Phase3Dependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
): Promise<ClinicLanguageSetting[]> {
  assertClinicAdmin(actor);
  const input = updateLanguageSettingsSchema.parse(rawInput);
  return deps.localizationRepo.upsertLanguageSettings(
    actor.clinicId,
    input.languages,
    actor.id,
  );
}

export async function createTranslationService(
  deps: Phase3Dependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
): Promise<TranslationEntryRecord> {
  assertClinicAdmin(actor);
  const input = createTranslationSchema.parse(rawInput);
  const existing = await deps.localizationRepo.listTranslations(
    actor.clinicId,
    input.languageCode,
  );
  if (hasDuplicateTranslationKey(existing, input.keyName, input.languageCode)) {
    throw new AppError(
      `Translation key '${input.keyName}' already exists for language '${input.languageCode}'.`,
      "DUPLICATE_TRANSLATION_KEY",
      409,
    );
  }
  return deps.localizationRepo.createTranslation({
    clinicId: actor.clinicId,
    keyName: input.keyName,
    category: input.category,
    description: input.description,
    isClinicalTerm: input.isClinicalTerm,
    isRequired: input.isRequired,
    languageCode: input.languageCode,
    translatedText: input.translatedText,
    needsMedicalReview: input.needsMedicalReview,
    changeReason: input.changeReason,
    changedBy: actor.id,
  });
}

export async function updateTranslationService(
  deps: Phase3Dependencies,
  actor: AuthenticatedActor,
  translationId: string,
  rawInput: unknown,
): Promise<TranslationEntryRecord> {
  assertClinicAdmin(actor);
  const input = updateTranslationSchema.parse(rawInput);
  const updated = await deps.localizationRepo.updateTranslation({
    clinicId: actor.clinicId,
    translationId,
    translatedText: input.translatedText,
    needsMedicalReview: input.needsMedicalReview,
    isActive: input.isActive,
    changeReason: input.changeReason,
    changedBy: actor.id,
  });
  if (!updated) {
    throw new AppError("Translation entry not found.", "TRANSLATION_NOT_FOUND", 404);
  }
  return updated;
}

export async function createPrescriptionTemplateService(
  deps: Phase3Dependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
): Promise<PrescriptionTemplateRecord> {
  const input = createPrescriptionTemplateSchema.parse(rawInput);
  if (input.scope === "CLINIC" && !isClinicAdmin(actor)) {
    throw new AppError(
      "Only clinic administrators can create clinic-wide prescription templates.",
      "FORBIDDEN",
      403,
    );
  }
  await assertLanguageEnabledForNewPrescription(deps, actor.clinicId, input.languageCode);

  return deps.templateRepo.createTemplate({
    clinicId: actor.clinicId,
    templateName: input.templateName,
    category: input.category,
    description: input.description ?? null,
    languageCode: input.languageCode,
    scope: input.scope,
    ownerDoctorId: input.scope === "DOCTOR" ? actor.id : null,
    defaultClinicalInstructions: input.defaultClinicalInstructions ?? null,
    defaultFollowUpInstructions: input.defaultFollowUpInstructions ?? null,
    items: input.items.map((item, idx) => ({
      medicineId: item.medicineId ?? null,
      medicineNameSnapshot: item.medicineNameSnapshot,
      strengthSnapshot: item.strengthSnapshot ?? null,
      dosageFormSnapshot: item.dosageFormSnapshot,
      dose: item.dose,
      frequency: item.frequency,
      duration: item.duration,
      quantity: item.quantity,
      mealTiming: item.mealTiming,
      specialInstructions: item.specialInstructions ?? null,
      sortOrder: item.sortOrder ?? idx,
    })),
    createdBy: actor.id,
  });
}

export function assertCanManageTemplate(
  actor: AuthenticatedActor,
  template: PrescriptionTemplateRecord,
): void {
  if (template.clinicId !== actor.clinicId) {
    throw new AppError("Template not found.", "TEMPLATE_NOT_FOUND", 404);
  }
  if (isClinicAdmin(actor)) return;
  if (template.scope === "CLINIC") {
    throw new AppError(
      "Only clinic administrators can modify clinic-wide templates.",
      "FORBIDDEN",
      403,
    );
  }
  if (template.ownerDoctorId !== actor.id) {
    throw new AppError(
      "You can only modify your own doctor templates.",
      "FORBIDDEN",
      403,
    );
  }
}

export async function updatePrescriptionTemplateService(
  deps: Phase3Dependencies,
  actor: AuthenticatedActor,
  templateId: string,
  rawInput: unknown,
): Promise<PrescriptionTemplateRecord> {
  const existing = await deps.templateRepo.findTemplateById(actor.clinicId, templateId);
  if (!existing) {
    throw new AppError("Template not found.", "TEMPLATE_NOT_FOUND", 404);
  }
  assertCanManageTemplate(actor, existing);

  const input = updatePrescriptionTemplateSchema.parse(rawInput);
  if (input.scope === "CLINIC" && !isClinicAdmin(actor)) {
    throw new AppError(
      "Only clinic administrators can assign clinic-wide template scope.",
      "FORBIDDEN",
      403,
    );
  }
  if (input.languageCode) {
    await assertLanguageEnabledForNewPrescription(deps, actor.clinicId, input.languageCode);
  }

  const updated = await deps.templateRepo.updateTemplate(actor.clinicId, templateId, {
    templateName: input.templateName,
    category: input.category,
    description: input.description,
    languageCode: input.languageCode,
    scope: input.scope,
    defaultClinicalInstructions: input.defaultClinicalInstructions,
    defaultFollowUpInstructions: input.defaultFollowUpInstructions,
    isActive: input.isActive,
    items: input.items?.map((item, idx) => ({
      medicineId: item.medicineId ?? null,
      medicineNameSnapshot: item.medicineNameSnapshot,
      strengthSnapshot: item.strengthSnapshot ?? null,
      dosageFormSnapshot: item.dosageFormSnapshot,
      dose: item.dose,
      frequency: item.frequency,
      duration: item.duration,
      quantity: item.quantity,
      mealTiming: item.mealTiming,
      specialInstructions: item.specialInstructions ?? null,
      sortOrder: item.sortOrder ?? idx,
    })),
    updatedBy: actor.id,
  });

  if (!updated) {
    throw new AppError("Template not found.", "TEMPLATE_NOT_FOUND", 404);
  }
  return updated;
}

export async function updateClinicPrescriptionSettingsService(
  deps: Phase3Dependencies,
  actor: AuthenticatedActor,
  rawInput: unknown,
): Promise<ClinicPrescriptionSettings> {
  assertClinicAdmin(actor);
  const input = updateClinicPrescriptionSettingsSchema.parse(rawInput);
  const existing = await deps.settingsRepo.getSettings(actor.clinicId);

  const next: ClinicPrescriptionSettings = {
    clinicId: actor.clinicId,
    clinicDisplayName: input.clinicDisplayName,
    clinicAddress: input.clinicAddress ?? null,
    clinicPhone: input.clinicPhone ?? null,
    clinicEmail: input.clinicEmail ? input.clinicEmail : null,
    clinicRegistrationDetails: input.clinicRegistrationDetails ?? null,
    logoStorageKey: existing?.logoStorageKey ?? null,
    logoMimeType: existing?.logoMimeType ?? null,
    logoWidth: existing?.logoWidth ?? null,
    logoHeight: existing?.logoHeight ?? null,
    headerText: input.headerText ?? null,
    footerText: input.footerText ?? null,
    doctorDisplayName: input.doctorDisplayName ?? null,
    doctorQualifications: input.doctorQualifications ?? null,
    doctorRegistrationNumber: input.doctorRegistrationNumber ?? null,
    signatureStorageKey: existing?.signatureStorageKey ?? null,
    printConfig: input.printConfig ?? existing?.printConfig ?? { ...DEFAULT_PRINT_CONFIG },
    updatedBy: actor.id,
    updatedAt: new Date(),
  };

  return deps.settingsRepo.upsertSettings(next);
}
