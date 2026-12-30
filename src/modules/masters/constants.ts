export const MASTER_CATEGORIES = [
  "medicines",
  "diseases",
  "symptoms",
  "dosages",
  "frequencies",
  "routes",
  "food-instructions",
] as const;

export type MasterCategory = (typeof MASTER_CATEGORIES)[number];

export const MEDICINE_CATEGORIES = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Injection",
  "Drops",
  "Ointment",
  "Cream",
  "Inhaler",
  "Powder",
  "Other",
] as const;

export const DOSAGE_FORMS = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Suspension",
  "Injection",
  "Drops",
  "Cream",
  "Ointment",
  "Gel",
  "Spray",
  "Other",
] as const;
