import type { TranslationKeyDefinition } from "@/modules/localization/types";

/**
 * Stable default translation dictionary for prescription rendering.
 *
 * QUALITY NOTICE:
 * English ('en') values are baseline verified UI labels.
 * Non-English ('hi', 'mr', 'kn') entries are baseline draft translations marked
 * with `needsMedicalReview: true` and MUST be reviewed by a qualified
 * native-language medical reviewer before clinical production deployment.
 * Medicine names, dosages, units, and numeric values are NEVER auto-translated.
 */
export const DEFAULT_TRANSLATION_KEYS: readonly TranslationKeyDefinition[] = [
  {
    keyName: "prescription.title",
    category: "prescription",
    description: "Main heading displayed on the printed prescription.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "PRESCRIPTION",
      hi: "पर्चा (प्रिस्क्रिप्शन)",
      mr: "प्रिस्क्रिप्शन (औषधोपचार चिठ्ठी)",
      kn: "ಔಷಧಿ ಚೀಟಿ (ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್)",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "prescription.date",
    category: "prescription",
    description: "Label for prescription issue date.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Date",
      hi: "दिनांक",
      mr: "दिनांक",
      kn: "ದಿನಾಂಕ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "prescription.token",
    category: "prescription",
    description: "Label for daily OPD token number.",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "Token No.",
      hi: "टोकन क्र.",
      mr: "टोकन क्र.",
      kn: "ಟೋಕನ್ ಸಂಖ್ಯೆ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "patient.label",
    category: "patient",
    description: "Label for patient full name.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Patient",
      hi: "रोगी",
      mr: "रुग्ण",
      kn: "ರೋಗಿ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "patient.age_gender",
    category: "patient",
    description: "Label for patient age and gender.",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "Age / Gender",
      hi: "आयु / लिंग",
      mr: "वय / लिंग",
      kn: "ವಯಸ್ಸು / ಲಿಂಗ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "patient.id",
    category: "patient",
    description: "Label for patient clinic identifier.",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "Patient ID",
      hi: "रोगी पहचान संख्या",
      mr: "रुग्ण ओळख क्रमांक",
      kn: "ರೋಗಿ ಗುರುತು ಸಂಖ್ಯೆ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "doctor.label",
    category: "doctor",
    description: "Label for consulting doctor.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Consulting Doctor",
      hi: "परामर्श चिकित्सक",
      mr: "तज्ज्ञ डॉक्टर",
      kn: "ಸಮಾಲೋಚಕ ವೈದ್ಯರು",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "doctor.reg_no",
    category: "doctor",
    description: "Label for medical council registration number.",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "Reg. No.",
      hi: "पंजीकरण सं.",
      mr: "नोंदणी क्र.",
      kn: "ನೋಂದಣಿ ಸಂಖ್ಯೆ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "diagnosis.heading",
    category: "diagnosis",
    description: "Label for clinical diagnosis section.",
    isClinicalTerm: true,
    isRequired: true,
    defaults: {
      en: "Diagnosis",
      hi: "निदान",
      mr: "निदान",
      kn: "ರೋಗನಿರ್ಣಯ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "notes.vitals",
    category: "notes",
    description: "Label for patient vitals summary.",
    isClinicalTerm: true,
    isRequired: false,
    defaults: {
      en: "Vitals",
      hi: "महत्वपूर्ण संकेत (वाइटल्स)",
      mr: "महत्त्वाची लक्षणे (व्हायटल्स)",
      kn: "ಜೀವಸೂಚಕಗಳು (ವೈಟಲ್ಸ್)",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "medicine.heading",
    category: "medicine",
    description: "Heading for the prescribed medicine table.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Rx Medicines",
      hi: "निर्धारित दवाइयाँ (Rx)",
      mr: "दिलेली औषधे (Rx)",
      kn: "ಸೂಚಿಸಿದ ಔಷಧಿಗಳು (Rx)",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "medicine.name_col",
    category: "medicine",
    description: "Column heading for medicine name.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Medicine",
      hi: "दवाई",
      mr: "औषध",
      kn: "ಔಷಧಿ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "dosage.col",
    category: "dosage",
    description: "Column heading for dose and frequency.",
    isClinicalTerm: true,
    isRequired: true,
    defaults: {
      en: "Dose / Frequency",
      hi: "खुराक / आवृत्ति",
      mr: "मात्रा / वारंवारता",
      kn: "ಪ್ರಮಾಣ / ಆವರ್ತನ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "duration.col",
    category: "duration",
    description: "Column heading for duration and quantity.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Duration / Qty",
      hi: "अवधि / मात्रा",
      mr: "कालावधी / प्रमाण",
      kn: "ಅವಧಿ / ಸಂಖ್ಯೆ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "meal.col",
    category: "meal",
    description: "Column heading for meal timing.",
    isClinicalTerm: true,
    isRequired: true,
    defaults: {
      en: "Meal Timing",
      hi: "भोजन का समय",
      mr: "जेवणाची वेळ",
      kn: "ಊಟದ ಸಮಯ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "meal.before_food",
    category: "meal",
    description: "Meal timing value: before food.",
    isClinicalTerm: true,
    isRequired: false,
    defaults: {
      en: "Before Food",
      hi: "भोजन से पहले",
      mr: "जेवणापूर्वी",
      kn: "ಊಟಕ್ಕಿಂತ ಮೊದಲು",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "meal.after_food",
    category: "meal",
    description: "Meal timing value: after food.",
    isClinicalTerm: true,
    isRequired: false,
    defaults: {
      en: "After Food",
      hi: "भोजन के बाद",
      mr: "जेवणानंतर",
      kn: "ಊಟದ ನಂತರ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "meal.with_food",
    category: "meal",
    description: "Meal timing value: with food.",
    isClinicalTerm: true,
    isRequired: false,
    defaults: {
      en: "With Food",
      hi: "भोजन के साथ",
      mr: "जेवणासोबत",
      kn: "ಊಟದೊಂದಿಗೆ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "meal.empty_stomach",
    category: "meal",
    description: "Meal timing value: empty stomach.",
    isClinicalTerm: true,
    isRequired: false,
    defaults: {
      en: "Empty Stomach",
      hi: "खाली पेट",
      mr: "उपाशीपोटी",
      kn: "ಖಾಲಿ ಹೊಟ್ಟೆಯಲ್ಲಿ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "meal.at_bedtime",
    category: "meal",
    description: "Meal timing value: at bedtime.",
    isClinicalTerm: true,
    isRequired: false,
    defaults: {
      en: "At Bedtime",
      hi: "सोते समय",
      mr: "झोपताना",
      kn: "ಮಲಗುವ ಮುನ್ನ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "followup.heading",
    category: "followup",
    description: "Label for follow-up date.",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "Follow-up Date",
      hi: "पुनः जांच की तिथि",
      mr: "पुढील तपासणीची तारीख",
      kn: "ಮುಂದಿನ ಭೇಟಿ ದಿನಾಂಕ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "notes.general_instructions",
    category: "notes",
    description: "Heading for general clinical instructions.",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "General Instructions",
      hi: "सामान्य निर्देश",
      mr: "सामान्य सूचना",
      kn: "ಸಾಮಾನ್ಯ ಸೂಚನೆಗಳು",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "signature.label",
    category: "signature",
    description: "Label below doctor signature area.",
    isClinicalTerm: false,
    isRequired: true,
    defaults: {
      en: "Doctor's Signature",
      hi: "डॉक्टर के हस्ताक्षर",
      mr: "डॉक्टरांची स्वाक्षरी",
      kn: "ವೈದ್ಯರ ಸಹಿ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
  {
    keyName: "print.button",
    category: "print",
    description: "Label for A4 print button (hidden when printing).",
    isClinicalTerm: false,
    isRequired: false,
    defaults: {
      en: "Print A4 Prescription",
      hi: "A4 पर्चा प्रिंट करें",
      mr: "A4 प्रिस्क्रिप्शन प्रिंट करा",
      kn: "A4 ಔಷಧಿ ಚೀಟಿ ಮುದ್ರಿಸಿ",
    },
    needsMedicalReview: { en: false, hi: true, mr: true, kn: true },
  },
];

export function getEnglishDefaultMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const def of DEFAULT_TRANSLATION_KEYS) {
    map[def.keyName] = def.defaults.en;
  }
  return map;
}

export function getDefaultMapForLanguage(
  languageCode: "en" | "hi" | "mr" | "kn",
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const def of DEFAULT_TRANSLATION_KEYS) {
    map[def.keyName] = def.defaults[languageCode] || def.defaults.en;
  }
  return map;
}
