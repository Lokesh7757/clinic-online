# Phase 3 A4 Printing, Indic Fonts & Snapshot Immutability

## Offline-First Indic Font Rendering
CSS font variables are defined in `src/app/globals.css` with zero dependency on external Google Fonts CDNs:
- **Latin (`en`):** `"Noto Sans", "Segoe UI", Arial, sans-serif`
- **Devanagari (`hi`, `mr`):** `"Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif`
- **Kannada (`kn`):** `"Noto Sans Kannada", "Nirmala UI", "Tunga", sans-serif`

Windows 10/11 includes `Nirmala UI` with Devanagari and Kannada glyph coverage. For identical cross-device rendering, clinics may place licensed SIL OFL `Noto Sans`, `Noto Sans Devanagari`, and `Noto Sans Kannada` `.woff2` / `.ttf` files locally under `public/fonts/` and add `@font-face` declarations.

**Note on PDF Font Embedding:** This release uses browser A4 `@media print` rendering. Server-side PDF binary font embedding is **not** implemented and is **not** claimed.

## A4 Print Layout (`PrescriptionPrintView`)
- `@page { size: A4 portrait; margin: 12mm; }`
- Navigation, buttons, banners, and form controls are hidden via `print:hidden`.
- Individual medicine table rows use `break-inside: avoid` / `page-break-inside: avoid`.
- Supports all 18 required sections: clinic branding/details, doctor details, prescription heading, patient name/ID/age/gender, date, token number, vitals, diagnosis, medicine list, dosage, frequency, duration, meal timing, additional instructions, follow-up date, doctor signature area, and clinic footer.

## Immutable Finalized Prescription Snapshots
`buildImmutablePrescriptionSnapshot()` captures:
- Selected language code & resolved translations map
- Patient display snapshot
- Doctor display name, qualifications, and registration number
- Clinic branding & print configuration snapshot
- Clinical fields (diagnosis, instructions, follow-up, token, vitals summary)
- Optional template ID and version
- Missing translation keys list & creation timestamp

Historical prescriptions rendered with a `snapshot` display strictly from that snapshot so later edits to translations, branding, templates, or medicine master rows cannot alter past documents.
