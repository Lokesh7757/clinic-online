# Phase 3 Architecture — Multilingual Prescription & Print Customization

## Overview
Phase 3 extends the existing Phase 1 & Phase 2 Next.js App Router + SQL Server Express architecture with:
- Centralized localization (`src/modules/localization/`) for **English (`en`)**, **Hindi (`hi`)**, **Marathi (`mr`)**, and **Kannada (`kn`)**
- Versioned translation overrides with revision history (`TranslationKeys`, `TranslationValues`, `TranslationRevisionHistory`)
- Reusable doctor-owned and clinic-wide prescription templates (`PrescriptionTemplates`, `PrescriptionTemplateItems`)
- Clinic prescription branding & A4 print configuration (`ClinicPrescriptionSettings`)
- Immutable finalized prescription snapshots (`PrescriptionLocalizationSnapshots`)

## Module Layout
- `src/modules/localization/config/languages.ts` — Language metadata, locale, direction, and offline-first Indic font stacks.
- `src/modules/localization/types/index.ts` — Shared TypeScript interfaces.
- `src/modules/localization/schemas/index.ts` — Strict Zod v4 validation schemas.
- `src/modules/localization/translations/defaults.ts` — Stable translation dictionary with `needsMedicalReview` flags.
- `src/modules/localization/services/translation-service.ts` — Lookup, English fallback, missing-key detection, duplicate-key check, meal-timing mapping.
- `src/modules/localization/services/snapshot-service.ts` — Immutable snapshot builder for finalized prescriptions.
- `src/modules/localization/services/phase3-services.ts` — Authorization-enforced services.
- `src/modules/localization/repositories/` — Interfaces, SQL Server Express implementation, and container.
- `src/modules/localization/components/` — Client UI components for settings, translations, templates, and language selector.

## Security & Isolation
- All records are scoped by `ClinicId`.
- Only `CLINIC_ADMIN` may modify clinic language settings, translations, clinic-wide templates, or clinic prescription branding.
- Doctors may create, edit, and deactivate only their own `DOCTOR`-scoped templates.
- No patient data is sent to the cloud licensing service.
- Legacy MongoDB/Mongoose files remain untouched.
