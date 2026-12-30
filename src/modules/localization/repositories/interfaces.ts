import type {
  ClinicLanguageSetting,
  ClinicPrescriptionSettings,
  PrescriptionLocalizationSnapshot,
  PrescriptionTemplateItem,
  PrescriptionTemplateRecord,
  SupportedLanguageCode,
  TemplateCategory,
  TemplateScope,
  TranslationCategory,
  TranslationEntryRecord,
  TranslationRevisionRecord,
} from "@/modules/localization/types";

export interface LocalizationRepository {
  getLanguageSettings(clinicId: string): Promise<ClinicLanguageSetting[]>;
  upsertLanguageSettings(
    clinicId: string,
    updates: Array<{ languageCode: SupportedLanguageCode; isEnabled: boolean }>,
    updatedBy: string,
  ): Promise<ClinicLanguageSetting[]>;

  listTranslations(
    clinicId: string,
    languageCode?: SupportedLanguageCode,
  ): Promise<TranslationEntryRecord[]>;

  createTranslation(input: {
    clinicId: string;
    keyName: string;
    category: TranslationCategory;
    description: string;
    isClinicalTerm: boolean;
    isRequired: boolean;
    languageCode: SupportedLanguageCode;
    translatedText: string;
    needsMedicalReview: boolean;
    changeReason?: string;
    changedBy: string;
  }): Promise<TranslationEntryRecord>;

  updateTranslation(input: {
    clinicId: string;
    translationId: string;
    translatedText: string;
    needsMedicalReview?: boolean;
    isActive?: boolean;
    changeReason?: string;
    changedBy: string;
  }): Promise<TranslationEntryRecord | null>;

  listRevisions(
    clinicId: string,
    translationValueId?: string,
  ): Promise<TranslationRevisionRecord[]>;
}

export interface PrescriptionTemplateRepository {
  listTemplates(
    clinicId: string,
    filter?: {
      activeOnly?: boolean;
      languageCode?: SupportedLanguageCode;
      actorId?: string;
      includeAllDoctors?: boolean;
    },
  ): Promise<PrescriptionTemplateRecord[]>;

  findTemplateById(
    clinicId: string,
    templateId: string,
  ): Promise<PrescriptionTemplateRecord | null>;

  createTemplate(input: {
    clinicId: string;
    templateName: string;
    category: TemplateCategory;
    description: string | null;
    languageCode: SupportedLanguageCode;
    scope: TemplateScope;
    ownerDoctorId: string | null;
    defaultClinicalInstructions: string | null;
    defaultFollowUpInstructions: string | null;
    items: PrescriptionTemplateItem[];
    createdBy: string;
  }): Promise<PrescriptionTemplateRecord>;

  updateTemplate(
    clinicId: string,
    templateId: string,
    patch: {
      templateName?: string;
      category?: TemplateCategory;
      description?: string | null;
      languageCode?: SupportedLanguageCode;
      scope?: TemplateScope;
      defaultClinicalInstructions?: string | null;
      defaultFollowUpInstructions?: string | null;
      isActive?: boolean;
      items?: PrescriptionTemplateItem[];
      updatedBy: string;
    },
  ): Promise<PrescriptionTemplateRecord | null>;

  deactivateTemplate(
    clinicId: string,
    templateId: string,
    updatedBy: string,
  ): Promise<boolean>;
}

export interface ClinicPrescriptionSettingsRepository {
  getSettings(clinicId: string): Promise<ClinicPrescriptionSettings | null>;
  upsertSettings(
    settings: ClinicPrescriptionSettings,
  ): Promise<ClinicPrescriptionSettings>;
}

export interface PrescriptionSnapshotRepository {
  findByPrescriptionId(
    clinicId: string,
    prescriptionId: string,
  ): Promise<PrescriptionLocalizationSnapshot | null>;

  createSnapshot(
    snapshot: PrescriptionLocalizationSnapshot,
  ): Promise<PrescriptionLocalizationSnapshot>;
}
