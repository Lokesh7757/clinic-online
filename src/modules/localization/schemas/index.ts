import { z } from "zod";
import { SUPPORTED_LANGUAGE_CODES } from "@/modules/localization/config/languages";

export const languageCodeSchema = z.enum(SUPPORTED_LANGUAGE_CODES);

export const translationCategorySchema = z.enum([
  "prescription",
  "patient",
  "doctor",
  "medicine",
  "dosage",
  "duration",
  "meal",
  "diagnosis",
  "followup",
  "notes",
  "signature",
  "print",
]);

export const updateLanguageSettingsSchema = z.object({
  languages: z
    .array(
      z.object({
        languageCode: languageCodeSchema,
        isEnabled: z.boolean(),
      }),
    )
    .min(1)
    .refine(
      (items) => {
        const en = items.find((i) => i.languageCode === "en");
        return en ? en.isEnabled : true;
      },
      { message: "English (en) is the default fallback language and cannot be disabled." },
    ),
});

export const createTranslationSchema = z.object({
  keyName: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^[a-z0-9]+(\.[a-z0-9_]+)+$/, "Key must use dot notation like 'prescription.title'."),
  category: translationCategorySchema,
  description: z.string().trim().min(1).max(300),
  isClinicalTerm: z.boolean().default(false),
  isRequired: z.boolean().default(false),
  languageCode: languageCodeSchema,
  translatedText: z.string().trim().min(1, "Translation text cannot be empty.").max(1000),
  needsMedicalReview: z.boolean().default(false),
  changeReason: z.string().trim().max(300).optional(),
});

export const updateTranslationSchema = z.object({
  translatedText: z.string().trim().min(1, "Translation text cannot be empty.").max(1000),
  needsMedicalReview: z.boolean().optional(),
  isActive: z.boolean().optional(),
  changeReason: z.string().trim().max(300).optional(),
});

export const templateItemSchema = z.object({
  medicineId: z.string().uuid().nullable().optional(),
  medicineNameSnapshot: z.string().trim().min(1).max(160),
  strengthSnapshot: z.string().trim().max(80).nullable().optional(),
  dosageFormSnapshot: z.string().trim().min(1).max(40),
  dose: z.string().trim().min(1).max(80),
  frequency: z.string().trim().min(1).max(80),
  duration: z.string().trim().min(1).max(80),
  quantity: z.coerce.number().positive().max(10000),
  mealTiming: z.string().trim().min(1).max(40),
  specialInstructions: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(100).default(0),
});

export const templateCategorySchema = z.enum([
  "GENERAL",
  "FEVER",
  "COLD_COUGH",
  "GASTRIC",
  "FOLLOW_UP",
  "CUSTOM",
]);

export const createPrescriptionTemplateSchema = z.object({
  templateName: z.string().trim().min(2).max(160),
  category: templateCategorySchema.default("GENERAL"),
  description: z.string().trim().max(500).nullable().optional(),
  languageCode: languageCodeSchema.default("en"),
  scope: z.enum(["DOCTOR", "CLINIC"]).default("DOCTOR"),
  defaultClinicalInstructions: z.string().trim().max(2000).nullable().optional(),
  defaultFollowUpInstructions: z.string().trim().max(500).nullable().optional(),
  items: z.array(templateItemSchema).max(30).default([]),
});

export const updatePrescriptionTemplateSchema = createPrescriptionTemplateSchema
  .partial()
  .extend({
    isActive: z.boolean().optional(),
  });

export const printConfigSchema = z.object({
  paperSize: z.literal("A4").default("A4"),
  marginTopMm: z.coerce.number().min(5).max(35).default(12),
  marginRightMm: z.coerce.number().min(5).max(35).default(12),
  marginBottomMm: z.coerce.number().min(5).max(35).default(12),
  marginLeftMm: z.coerce.number().min(5).max(35).default(12),
  showLogo: z.boolean().default(true),
  showVitals: z.boolean().default(true),
  showDiagnosis: z.boolean().default(true),
  showTokenNumber: z.boolean().default(true),
  showDoctorSignature: z.boolean().default(true),
  showFooter: z.boolean().default(true),
  fontSizePt: z.coerce.number().min(8).max(14).default(10),
});

export const updateClinicPrescriptionSettingsSchema = z.object({
  clinicDisplayName: z.string().trim().min(2).max(160),
  clinicAddress: z.string().trim().max(500).nullable().optional(),
  clinicPhone: z.string().trim().max(40).nullable().optional(),
  clinicEmail: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(160)
    .nullable()
    .optional()
    .or(z.literal("")),
  clinicRegistrationDetails: z.string().trim().max(200).nullable().optional(),
  headerText: z.string().trim().max(500).nullable().optional(),
  footerText: z.string().trim().max(500).nullable().optional(),
  doctorDisplayName: z.string().trim().max(160).nullable().optional(),
  doctorQualifications: z.string().trim().max(200).nullable().optional(),
  doctorRegistrationNumber: z.string().trim().max(100).nullable().optional(),
  printConfig: printConfigSchema.optional(),
});
