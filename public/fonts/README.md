# Offline-First Indic Font Bundle (`public/fonts/`)

The clinic application runs offline on Windows 10/11 without calling external font CDNs.

## Required SIL Open Font License (OFL 1.1) Font Files

Place the verified static `.ttf` or `.woff2` files below in this directory before shipping the Windows installer:

- `NotoSans-Regular.woff2` (Latin / English)
- `NotoSans-Bold.woff2`
- `NotoSansDevanagari-Regular.woff2` (Hindi & Marathi conjuncts/vowel signs)
- `NotoSansDevanagari-Bold.woff2`
- `NotoSansKannada-Regular.woff2` (Kannada conjuncts/ottakshara/diacritics)
- `NotoSansKannada-Bold.woff2`

## Status

- CSS `@font-face` declarations with offline local system fallbacks (`Nirmala UI`, `Mangal`, `Tunga`, `Segoe UI`) are configured in `src/app/globals.css`.
- Binary `.woff2` font assets are **NOT** yet placed in `public/fonts/` in this environment (offline sandbox has no external download access).
- Manual browser A4 print QA for Devanagari and Kannada conjunct rendering remains **PENDING**.
- Server-side binary PDF font embedding is **NOT** implemented; browser print (`window.print()`) is the active print path.
