# Phase 3 Localization & Translation Management

## Supported Languages
| Code | English Name | Native Name | Locale | Direction | Default |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `en` | English | English | `en-IN` | LTR | Yes (cannot be disabled) |
| `hi` | Hindi | हिन्दी | `hi-IN` | LTR | No |
| `mr` | Marathi | मराठी | `mr-IN` | LTR | No |
| `kn` | Kannada | ಕನ್ನಡ | `kn-IN` | LTR | No |

## Fallback & Safety Rules
1. Clinic-specific active overrides in `dbo.TranslationValues` take precedence over default dictionary strings.
2. Missing or empty values automatically fall back to **English (`en`)** and are reported in `missingKeys`.
3. Raw translation keys (e.g. `prescription.title`) are never rendered to patients.
4. Medicine names, strengths, dosage forms, units, and numeric values are **never** automatically translated.
5. Disabling a non-English language prevents it from being selected for new prescriptions or templates, while historical prescriptions remain viewable and printable.
6. The selected prescription language applies only to the prescription document — it does not switch the rest of the dashboard UI.

## Medical Review Notice
Baseline Hindi, Marathi, and Kannada strings in `src/modules/localization/translations/defaults.ts` are flagged `needsMedicalReview: true`. A qualified native-language medical reviewer must verify and clear those flags in **Settings → Translations** before clinical production use.

## Versioning & Audit
Every translation create/update writes a record to `dbo.TranslationRevisionHistory` capturing previous text, new text, version increment, reason, `ChangedBy`, and `ChangedAt` (UTC).

## API Note on Dynamic Segment
Next.js App Router does not allow sibling dynamic folders (`[language]` and `[translationId]`) under `/api/localization/translations/`. Accordingly:
- `GET /api/localization/translations/[languageCode]` returns the resolved translation bundle for `en | hi | mr | kn`.
- `PUT /api/localization/translations/[translationId]` updates a translation value by UUID with revision history.
