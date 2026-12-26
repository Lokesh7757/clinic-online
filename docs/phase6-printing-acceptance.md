# Phase 6 Multilingual Printing & Font Acceptance Checklist

## Implemented

- Offline-first `@font-face` declarations in `src/app/globals.css`:
  - `Noto Sans` (English / Latin)
  - `Noto Sans Devanagari` (Hindi & Marathi)
  - `Noto Sans Kannada` (Kannada)
- Local system fallbacks (`Segoe UI`, `Nirmala UI`, `Mangal`, `Tunga`).
- Font bundle specification in `public/fonts/README.md`.
- Enhanced `@media print` A4 rules (`@page { size: A4 portrait; margin: 12mm; }`, `break-inside: avoid` on rows/sections, `thead { display: table-header-group; }`, `break-after: avoid` on headings) covering `.rx-print-document`, `.ipd-discharge-print`, and `.billing-print-document`.
- Clinic logo & doctor signature upload/preview/delete integrated into `/settings/prescription`.

## Pending Manual Verification

- Place verified SIL OFL 1.1 `.woff2` binary font files into `public/fonts/` before packaging the Windows installer.
- Run manual browser A4 Print Preview QA in Chrome/Edge on Windows 10/11 for:
  - English, Hindi, Marathi, and Kannada conjuncts/vowel signs/ottakshara.
  - Multi-page prescriptions (no clipped rows, repeating table headers, no extra blank pages).
  - Clinic logo & doctor signature placement.
  - IPD discharge summaries and billing invoices/receipts.
- Server-side binary PDF font embedding is **NOT** implemented; browser print (`window.print()`) is the active print path.
