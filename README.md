# Clinic Management System

OPD foundation for a single-doctor general physician clinic. Built as a modular monolith with Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui conventions, Auth.js, Mongoose, and MongoDB Atlas. IPD is outside v1 scope.

## Requirements

- Node.js 20.19 or newer
- MongoDB Atlas replica set, or a local replica set for transaction workflows

## Local setup

1. Create an Atlas cluster with a database user and network access restricted to trusted IPs. Transactions require a replica set; Atlas clusters provide this.
2. Copy `.env.example` to `.env` and set `MONGODB_URI`, a unique `AUTH_SECRET` of at least 32 characters, and `NEXT_PUBLIC_APP_URL`.
3. Install dependencies with `npm install`.
4. Create production-style indexes with `npm run db:indexes` (development auto-indexing is enabled).
5. Provision the single doctor account with `npm run db:create-doctor`; it prompts for the password without echo.
6. Start the app with `npm run dev` and open `http://localhost:3000`.

## Architecture

`src/app` owns routes and layouts. `src/modules` contains feature workflows. `src/models` contains Mongoose schemas and indexes. `src/lib/mongodb.ts` reuses one cached connection/promise across requests and hot reloads. `src/lib/transaction.ts` centralizes replica-set transactions. Keep database access server-side and authenticate/authorize inside every server action and route handler; the dashboard layout is not a mutation security boundary.

Relationships use ObjectId references across unbounded histories. Prescription items and invoice lines are embedded snapshots because they are bounded and must preserve the issued values if master records change. Patient, visit, consultation, stock, payment, and audit histories remain in separate collections. Master records have an `active` flag, and patients can be archived. Historical records should be voided or corrected with auditable entries rather than deleted.

Money is stored as integer paise. All writes involving money validate safe integer amounts and critical stock/payment/token operations must use `withMongoTransaction`. MongoDB transactions require Atlas or another replica set deployment; standalone local MongoDB does not support them. Date-only token allocation keys must be computed in `CLINIC_TIMEZONE`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright browser tests |
| `npm run db:indexes` | Create declared MongoDB indexes before production traffic |
| `npm run db:verify-transactions` | Verify replica-set transactions using a rolled-back audit probe |
| `npm run db:create-doctor` | Provision the first doctor account |
| `npm run build` | Production build |

## Authentication and privacy

Auth.js Credentials verifies bcrypt hashes and issues eight-hour JWT sessions. There is no public registration route. Doctor provisioning is first-run only and enforces a unique primary-doctor index. Keep `AUTH_SECRET` and `MONGODB_URI` in the deployment secret store. Do not log patient details, credentials, consultation text, or prescription contents. Audit logs intentionally accept only limited metadata fields.

Use separate Atlas databases/projects for development, tests, and production. Automated tests do not contain real patient records. Configure Atlas backups and periodically verify restoration. Restrict database network access, use a least-privilege database user, and enable TLS (Atlas connection strings do so by default).

## CI and deployment

GitHub Actions checks dependency installation, lint, type checking, unit tests, browser tests, and a production build on pull requests and pushes to `main`/`develop`. Protect `main` and require these checks in repository settings. GitHub repository creation, branch protection, Atlas provisioning, Vercel linking, and production secrets require account access and are not configured by this local scaffold.

For Vercel, configure `MONGODB_URI`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`, and `CLINIC_TIMEZONE`. Run `npm run db:indexes` against the target Atlas database before routing production traffic. Verify the application login and database connectivity from the deployed environment. Atlas connectivity and transaction behavior cannot be verified without the project’s Atlas credentials.

## Scope

This repository provides the architecture scaffold, collection schemas, authentication foundation, protected dashboard shell, connection/index utilities, and CI workflows. OPD feature workflows, clinic onboarding screens, Atlas/Vercel account setup, production backup policy, and final deployment remain operational or feature work for the owning team.
# clinic-online
