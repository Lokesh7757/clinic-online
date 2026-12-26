export type SupportedLanguageCode = "en" | "hi" | "mr" | "kn";

export type TranslationCategory =
  | "prescription"
  | "patient"
  | "doctor"
  | "medicine"
  | "dosage"
  | "duration"
  | "meal"
  | "diagnosis"
  | "followup"
  | "notes"
  | "signature"
  | "print";

export interface LanguageMetadata {
  code: SupportedLanguageCode;
  englishName: string;
  nativeName: string;
  displayDirection: "ltr" | "rtl";
  locale: string;
  fontFamily: string;
  cssFontVariable: string;
  defaultEnabled: boolean;
  isDefault: boolean;
  requiresMedicalReviewWarning: boolean;
  offlineFontNote: string;
}

export interface ClinicLanguageSetting {
  clinicId: string;
  languageCode: SupportedLanguageCode;
  isEnabled: boolean;
  isDefault: boolean;
  updatedBy: string | null;
  updatedAt: Date;
}

export interface TranslationKeyDefinition {
  keyName: string;
  category: TranslationCategory;
  description: string;
  isClinicalTerm: boolean;
  isRequired: boolean;
  defaults: Record<SupportedLanguageCode, string>;
  needsMedicalReview: Record<SupportedLanguageCode, boolean>;
}

export interface TranslationEntryRecord {
  id: string;
  clinicId: string;
  keyName: string;
  category: TranslationCategory;
  description: string;
  isClinicalTerm: boolean;
  isRequired: boolean;
  languageCode: SupportedLanguageCode;
  translatedText: string;
  needsMedicalReview: boolean;
  isActive: boolean;
  version: number;
  updatedBy: string | null;
  updatedAt: Date;
}

export interface TranslationRevisionRecord {
  id: string;
  clinicId: string;
  translationValueId: string;
  keyName: string;
  languageCode: SupportedLanguageCode;
  previousText: string | null;
  newText: string;
  previousVersion: number;
  newVersion: number;
  changeReason: string | null;
  changedBy: string;
  changedAt: Date;
}

export type TemplateCategory =
  | "GENERAL"
  | "FEVER"
  | "COLD_COUGH"
  | "GASTRIC"
  | "FOLLOW_UP"
  | "CUSTOM";

export type TemplateScope = "DOCTOR" | "CLINIC";

export interface PrescriptionTemplateItem {
  id?: string;
  medicineId: string | null;
  medicineNameSnapshot: string;
  strengthSnapshot: string | null;
  dosageFormSnapshot: string;
  dose: string;
  frequency: string;
  duration: string;
  quantity: number;
  mealTiming: string;
  specialInstructions: string | null;
  sortOrder: number;
}

export interface PrescriptionTemplateRecord {
  id: string;
  clinicId: string;
  templateName: string;
  category: TemplateCategory;
  description: string | null;
  languageCode: SupportedLanguageCode;
  scope: TemplateScope;
  ownerDoctorId: string | null;
  defaultClinicalInstructions: string | null;
  defaultFollowUpInstructions: string | null;
  version: number;
  isActive: boolean;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  items: PrescriptionTemplateItem[];
}

export interface PrescriptionPrintConfig {
  paperSize: "A4";
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  showLogo: boolean;
  showVitals: boolean;
  showDiagnosis: boolean;
  showTokenNumber: boolean;
  showDoctorSignature: boolean;
  showFooter: boolean;
  fontSizePt: number;
}

export interface ClinicPrescriptionSettings {
  clinicId: string;
  clinicDisplayName: string;
  clinicAddress: string | null;
  clinicPhone: string | null;
  clinicEmail: string | null;
  clinicRegistrationDetails: string | null;
  logoStorageKey: string | null;
  logoMimeType: string | null;
  logoWidth: number | null;
  logoHeight: number | null;
  headerText: string | null;
  footerText: string | null;
  doctorDisplayName: string | null;
  doctorQualifications: string | null;
  doctorRegistrationNumber: string | null;
  signatureStorageKey: string | null;
  printConfig: PrescriptionPrintConfig;
  updatedBy: string | null;
  updatedAt: Date;
}

export interface PrescriptionLocalizationSnapshot {
  id: string;
  clinicId: string;
  prescriptionId: string;
  languageCode: SupportedLanguageCode;
  translations: Record<string, string>;
  patientSnapshot: {
    patientId: string;
    fullName: string;
    identifier: string;
    ageYears: number | null;
    gender: string | null;
  };
  doctorSnapshot: {
    doctorId: string;
    displayName: string;
    qualifications: string | null;
    registrationNumber: string | null;
  };
  clinicBrandingSnapshot: {
    clinicDisplayName: string;
    clinicAddress: string | null;
    clinicPhone: string | null;
    clinicEmail: string | null;
    clinicRegistrationDetails: string | null;
    headerText: string | null;
    footerText: string | null;
    logoStorageKey: string | null;
    signatureStorageKey: string | null;
    printConfig: PrescriptionPrintConfig;
  };
  clinicalSnapshot: {
    diagnosisReference: string | null;
    generalInstructions: string | null;
    followUpDate: string | null;
    tokenNumber: number | null;
    vitalsSummary: string | null;
  };
  templateId: string | null;
  templateVersion: number | null;
  missingTranslationKeys: string[];
  snapshotCreatedAt: Date;
  createdBy: string;
}
