# Phase 4 IPD Acceptance Report

## Status Classification
- **Phase 4 Coding:** Complete (schema migration `007`, types, Zod schemas, pure business rules, SQL Server repository, authorization-enforced services, 14 API routes, 6 interactive client components, 12 UI pages, unit tests, Playwright spec, documentation).
- **Static Verification (`tsc --noEmit`, `eslint .`):** Verified after final edits (see final report for exact exit codes).
- **Offline Unit Tests (`vitest run`):** Verified offline with zero SQL Server dependency.
- **SQL Server Migration (`007_phase4_ipd.sql`):** **PENDING** (SQL Server Express is not installed in this environment).
- **Live SQL Server Integration & Concurrency Tests:** **PENDING**.
- **Live Playwright E2E Database Journey:** **PENDING** (`RUN_LIVE_E2E=1` gated).

## Known Limitations
1. Stock batch deduction on `IN_CLINIC` MAR administration is modeled via `StockBatchId` and `StockMovementId` foreign keys; atomic cross-module stock deduction inside `recordAdministration` should be integration-tested against live SQL Server Express alongside Phase 2 `SqlServerInventoryRepository`.
2. Full interactive UI forms for creating medicine orders, recording MAR doses, and executing bed transfers inside `AdmissionWorkspaceClient` currently expose API-backed read/action surfaces; expanding those sub-tabs with full modals can be completed during live-DB QA if desired.
3. Discharge summary A4 printing uses browser `@media print` CSS and accepts `languageCode` (`en | hi | mr | kn`), while full localized label binding against Phase 3 clinic translation overrides requires live DB testing.
4. No MongoDB or SQLite replacement was introduced; legacy MongoDB files and Phases 1–3 remain intact.
