# Phase 4 IPD Architecture

## Overview
The IPD (In-Patient Department) module (`src/modules/ipd/`) extends Phases 1–3 without duplicating patients, doctors, medicines, inventory, invoices, or localization services.

## Layering
- `types/index.ts` — Strongly typed domain models for wards, beds, admissions, observations, progress notes, medicine orders, MAR, transfers, discharge summaries, and IPD charges.
- `schemas/index.ts` — Strict Zod v4 request schemas enforcing required reasons, valid vitals ranges, explicit schedule formats, and non-negative monetary values.
- `services/ipd-rules.ts` — Pure, offline-testable business rules (admission number formatting, status transitions, explicit schedule expansion, MAR reason checks, daily bed charge idempotency keys, integer-paise line totals, stay duration, mandatory discharge checks).
- `services/ipd-services.ts` — Authorization-enforced service functions delegating patient ownership checks to `assertCanAccessPatient()`.
- `repositories/interfaces.ts` & `sqlserver-repositories.ts` — SQL Server Express data access using `withSqlTransaction`, `UPDLOCK`/`ROWLOCK` bed allocation locks, and `HOLDLOCK` admission number counters.

## Isolation & Security
- Every API endpoint authenticates via `requireUser()` and checks clinic scope and doctor-wise patient ownership server-side.
- Client-supplied clinic IDs, doctor IDs, or computed totals are ignored.
- All inpatient clinical data remains local in SQL Server Express; nothing is sent to the cloud licensing service.
