# Phase 7 Indic Fonts & Printing Acceptance

> **Overall Status:** **PENDING LIVE VERIFICATION** — CSS `@font-face` rules, local system fallbacks, and A4 `@media print` pagination styles are implemented. Genuine SIL OFL 1.1 `.woff2` binary font files are NOT yet bundled (`0` `.woff2` files in `public/fonts/`), and physical browser/printer QA has NOT been executed.

## Status by Language

| Language | Script | CSS `@font-face` | Bundled `.woff2` Binary | Offline Browser A4 Print QA |
| --- | --- | --- | --- | --- |
| English (`en`) | Latin | Configured (`Noto Sans`) | **PENDING** (`0` files) | **PENDING** |
| Hindi (`hi`) | Devanagari | Configured (`Noto Sans Devanagari`) | **PENDING** (`0` files) | **PENDING** |
| Marathi (`mr`) | Devanagari | Configured (`Noto Sans Devanagari`) | **PENDING** (`0` files) | **PENDING** |
| Kannada (`kn`) | Kannada | Configured (`Noto Sans Kannada`) | **PENDING** (`0` files) | **PENDING** |

## Required Actions Before Acceptance

1. Download genuine SIL Open Font License 1.1 `.woff2` files (`NotoSans`, `NotoSansDevanagari`, `NotoSansKannada` Regular + Bold) and include the OFL license text inside `public/fonts/`.
2. Disconnect internet access and verify zero network font failures in Chrome/Edge DevTools.
3. Print-test OPD prescriptions, IPD discharge summaries, invoices, and receipts on A4 paper verifying conjuncts, vowel signs/diacritics, wrapping, logo/signature positioning, and multi-page headers.
