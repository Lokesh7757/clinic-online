# Phase 3 Acceptance Report

## Status Summary
- **Coding complete:** Yes (localization, translation management, templates, clinic branding, A4 multilingual print view, immutable snapshots, SQL migration `006`, unit & Playwright specs, docs).
- **Static checks (`tsc --noEmit`, `eslint .`):** Verified after final edit (see final chat report for exact output).
- **Mock/unit tests (`vitest run`):** Verified offline with zero SQL Server dependency.
- **Live SQL Server migration (`006_phase3_localization.sql`):** **Pending** — SQL Server Express is not installed in this environment.
- **Live SQL Server integration tests:** **Pending**.
- **Browser A4 print QA (Indic conjunct rendering across Chrome/Edge):** **Pending** — requires manual visual QA on target clinic machines.
- **Server-side PDF binary font embedding:** **Not implemented** (browser A4 print CSS is used).

## SQL Server Migration Execution Commands (For Later Execution)
Run against an **isolated test database** after migrations `001`–`005`:

```powershell
sqlcmd -S localhost\SQLEXPRESS -E -d ClinicOnline_Test -i "database\sqlserver\006_phase3_localization.sql"
```

## Known Limitations
1. Baseline Hindi, Marathi, and Kannada translations are flagged `needsMedicalReview: true` and require review by a qualified native-language medical reviewer before clinical deployment.
2. Offline font rendering currently relies on installed local fonts (`Noto Sans*` when added to `public/fonts/` or Windows `Nirmala UI` / `Mangal` / `Tunga`).
3. Clinic logo/signature binary upload endpoint integration with `LocalFilesystemStorageProvider` is represented by `LogoStorageKey` / `SignatureStorageKey` schema fields and settings API; binary image upload UI for logos/signatures can be wired when live storage testing is ready.
4. `PrescriptionLocalizationSnapshots` persistence inside `POST /api/prescriptions/[prescriptionId]` requires live SQL Server execution testing once SQL Server Express is installed.
