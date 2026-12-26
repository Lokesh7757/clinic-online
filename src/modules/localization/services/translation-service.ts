import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGE_CONFIG,
} from "@/modules/localization/config/languages";
import { DEFAULT_TRANSLATION_KEYS } from "@/modules/localization/translations/defaults";
import type {
  SupportedLanguageCode,
  TranslationEntryRecord,
} from "@/modules/localization/types";

export interface ResolvedTranslationBundle {
  languageCode: SupportedLanguageCode;
  translations: Record<string, string>;
  missingKeys: string[];
  reviewRequiredKeys: string[];
  usedEnglishFallback: boolean;
}

/**
 * Resolves a clinic's translation dictionary for a target language.
 * Rules:
 * 1. Clinic-specific active TranslationEntryRecord overrides default dictionary values.
 * 2. Missing/empty values fall back to English (never exposing raw translation keys).
 * 3. Missing required keys are reported so admins/doctors can see warnings.
 * 4. Entries flagged `needsMedicalReview` are surfaced to reviewers.
 */
export function resolveTranslations(
  languageCode: SupportedLanguageCode,
  clinicEntries: TranslationEntryRecord[] = [],
  includeDefaults = true,
): ResolvedTranslationBundle {
  const englishOverrides = new Map<string, TranslationEntryRecord>();
  const targetOverrides = new Map<string, TranslationEntryRecord>();

  for (const entry of clinicEntries) {
    if (!entry.isActive) continue;
    if (entry.languageCode === DEFAULT_LANGUAGE_CODE) {
      englishOverrides.set(entry.keyName, entry);
    }
    if (entry.languageCode === languageCode) {
      targetOverrides.set(entry.keyName, entry);
    }
  }

  const translations: Record<string, string> = {};
  const missingKeys: string[] = [];
  const reviewRequiredKeys: string[] = [];
  let usedEnglishFallback = false;

  const knownKeys = new Set<string>();
  for (const def of DEFAULT_TRANSLATION_KEYS) knownKeys.add(def.keyName);
  for (const entry of clinicEntries) knownKeys.add(entry.keyName);

  for (const keyName of knownKeys) {
    const def = DEFAULT_TRANSLATION_KEYS.find((k) => k.keyName === keyName);
    const targetEntry = targetOverrides.get(keyName);
    const englishEntry = englishOverrides.get(keyName);

    const targetValue = targetEntry?.translatedText?.trim()
      ? targetEntry.translatedText.trim()
      : includeDefaults
        ? def?.defaults[languageCode]?.trim()
        : undefined;

    const englishValue = englishEntry?.translatedText?.trim()
      ? englishEntry.translatedText.trim()
      : def?.defaults.en?.trim() ?? "";

    if (targetValue) {
      translations[keyName] = targetValue;
      const needsReview = targetEntry
        ? targetEntry.needsMedicalReview
        : Boolean(def?.needsMedicalReview[languageCode]);
      if (needsReview && languageCode !== DEFAULT_LANGUAGE_CODE) {
        reviewRequiredKeys.push(keyName);
      }
    } else if (englishValue) {
      translations[keyName] = englishValue;
      if (languageCode !== DEFAULT_LANGUAGE_CODE) {
        usedEnglishFallback = true;
        missingKeys.push(keyName);
      }
    } else {
      // Never expose raw keyName to patients; use a safe empty string fallback.
      translations[keyName] = "";
      missingKeys.push(keyName);
    }
  }

  return {
    languageCode,
    translations,
    missingKeys,
    reviewRequiredKeys,
    usedEnglishFallback,
  };
}

/**
 * Looks up a single translation key safely with English fallback.
 * Never returns a raw translation key like "prescription.title" to end users.
 */
export function tLabel(
  translations: Record<string, string> | undefined,
  keyName: string,
  fallbackText = "",
): string {
  const value = translations?.[keyName]?.trim();
  if (value) return value;
  const def = DEFAULT_TRANSLATION_KEYS.find((k) => k.keyName === keyName);
  if (def?.defaults.en) return def.defaults.en;
  return fallbackText;
}

/**
 * Validates that a new translation key is not duplicated for the same
 * (clinicId, keyName, languageCode) tuple.
 */
export function hasDuplicateTranslationKey(
  existing: TranslationEntryRecord[],
  keyName: string,
  languageCode: SupportedLanguageCode,
): boolean {
  const normalized = keyName.trim().toLowerCase();
  return existing.some(
    (entry) =>
      entry.keyName.trim().toLowerCase() === normalized &&
      entry.languageCode === languageCode,
  );
}

/**
 * Maps stored MealTiming enum values to localized dictionary keys.
 */
export function mealTimingToTranslationKey(mealTiming: string): string | null {
  switch (mealTiming) {
    case "BEFORE_FOOD":
      return "meal.before_food";
    case "AFTER_FOOD":
      return "meal.after_food";
    case "WITH_FOOD":
      return "meal.with_food";
    case "EMPTY_STOMACH":
      return "meal.empty_stomach";
    case "AT_BEDTIME":
      return "meal.at_bedtime";
    default:
      return null;
  }
}

export function formatLanguageOptionLabel(code: SupportedLanguageCode): string {
  const meta = LANGUAGE_CONFIG[code];
  if (meta.code === "en") return meta.englishName;
  return `${meta.nativeName} (${meta.englishName})`;
}
