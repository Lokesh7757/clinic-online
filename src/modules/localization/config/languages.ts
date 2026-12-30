import type {
  LanguageMetadata,
  PrescriptionPrintConfig,
  SupportedLanguageCode,
} from "@/modules/localization/types";

export const DEFAULT_LANGUAGE_CODE: SupportedLanguageCode = "en";

export const SUPPORTED_LANGUAGE_CODES: readonly SupportedLanguageCode[] = [
  "en",
  "hi",
  "mr",
  "kn",
] as const;

/**
 * Centralized metadata for supported prescription languages.
 * Fonts reference local CSS font stacks so offline clinic printing does not
 * depend on external Google Fonts CDN calls.
 */
export const LANGUAGE_CONFIG: Record<SupportedLanguageCode, LanguageMetadata> = {
  en: {
    code: "en",
    englishName: "English",
    nativeName: "English",
    displayDirection: "ltr",
    locale: "en-IN",
    fontFamily: '"Noto Sans", "Segoe UI", Arial, sans-serif',
    cssFontVariable: "var(--font-rx-latin)",
    defaultEnabled: true,
    isDefault: true,
    requiresMedicalReviewWarning: false,
    offlineFontNote:
      "Uses local system Latin sans-serif fallback until Noto Sans TTF/WOFF2 assets are bundled under public/fonts/.",
  },
  hi: {
    code: "hi",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    displayDirection: "ltr",
    locale: "hi-IN",
    fontFamily: '"Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif',
    cssFontVariable: "var(--font-rx-devanagari)",
    defaultEnabled: true,
    isDefault: false,
    requiresMedicalReviewWarning: true,
    offlineFontNote:
      "Uses local Noto Sans Devanagari (when installed/bundled) with Windows Nirmala UI / Mangal fallback for Devanagari conjuncts.",
  },
  mr: {
    code: "mr",
    englishName: "Marathi",
    nativeName: "मराठी",
    displayDirection: "ltr",
    locale: "mr-IN",
    fontFamily: '"Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif',
    cssFontVariable: "var(--font-rx-devanagari)",
    defaultEnabled: true,
    isDefault: false,
    requiresMedicalReviewWarning: true,
    offlineFontNote:
      "Uses local Noto Sans Devanagari (when installed/bundled) with Windows Nirmala UI / Mangal fallback for Marathi Devanagari script.",
  },
  kn: {
    code: "kn",
    englishName: "Kannada",
    nativeName: "ಕನ್ನಡ",
    displayDirection: "ltr",
    locale: "kn-IN",
    fontFamily: '"Noto Sans Kannada", "Nirmala UI", "Tunga", sans-serif',
    cssFontVariable: "var(--font-rx-kannada)",
    defaultEnabled: true,
    isDefault: false,
    requiresMedicalReviewWarning: true,
    offlineFontNote:
      "Uses local Noto Sans Kannada (when installed/bundled) with Windows Nirmala UI / Tunga fallback for Kannada vowel marks and ottakshara.",
  },
};

export const DEFAULT_PRINT_CONFIG: PrescriptionPrintConfig = {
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
};

export function isSupportedLanguageCode(value: string): value is SupportedLanguageCode {
  return (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(value);
}

export function getLanguageMetadata(code: SupportedLanguageCode): LanguageMetadata {
  return LANGUAGE_CONFIG[code] ?? LANGUAGE_CONFIG[DEFAULT_LANGUAGE_CODE];
}
