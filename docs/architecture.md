# Technical architecture

## Runtime boundaries

App Router pages and layouts are server rendered by default. Client components are limited to interactive controls. Route handlers and server actions validate input, authenticate the actor, and call feature services. Feature modules own domain rules; shared infrastructure lives in `src/lib`. Mongoose models are imported by server code only.

`connectMongoDB` caches both the active Mongoose connection and the in-flight connection promise on `globalThis`, so concurrent requests and development hot reloads reuse the same connection. The runtime pool is capped for serverless hosting. Production auto-index creation is disabled; `npm run db:indexes` creates declared indexes as an explicit release operation.

Every read and mutation must enforce authorization at its server entry point. The dashboard layout redirects anonymous users, but that does not replace authorization in route handlers or server actions. Before adding more users or clinics, introduce explicit roles and clinic scope.

## Collections and relationships

The initial model set contains 19 collections: Users, ClinicSettings, Patients, Visits, TokenCounters, Consultations, Vitals, Diseases, Symptoms, Medicines, MedicineForms, Units, Prescriptions, StockBatches, StockMovements, Dispensings, Invoices, Payments, and AuditLogs.

Patients have many visits. A visit has at most one consultation. Consultations reference disease and symptom masters and have one vitals record. Prescriptions reference the patient, visit, and consultation; their bounded medicine items are embedded immutable snapshots. Stock batches and stock movements remain separate to avoid unbounded histories. Dispensing records reference a prescription item and stock batch. Invoices embed a bounded list of immutable line snapshots; payments remain separate. Audit logs reference actors and entity IDs but do not retain free-form clinical content.

```mermaid
erDiagram
  User ||--o{ AuditLog : performs
  Patient ||--o{ Visit : attends
  Visit ||--o| Consultation : has
  Patient ||--o{ Consultation : receives
  Consultation ||--o| Vitals : records
  Consultation }o--o{ Disease : diagnoses
  Consultation }o--o{ Symptom : notes
  Patient ||--o{ Prescription : receives
  Consultation ||--o{ Prescription : issues
  Prescription ||--|{ PrescriptionItem : embeds
  Medicine ||--o{ PrescriptionItem : referenced_by
  Medicine ||--o{ StockBatch : stocked_as
  Medicine ||--o{ StockMovement : tracks
  Prescription ||--o{ Dispensing : fulfilled_by
  StockBatch ||--o{ Dispensing : dispensed_from
  Patient ||--o{ Invoice : billed
  Invoice ||--|{ InvoiceLine : embeds
  Invoice ||--o{ Payment : paid_by
  TokenCounter ||--o{ Visit : allocates
  MedicineForm ||--o{ Medicine : classifies
  Unit ||--o{ Medicine : measures
```

## Data integrity and transactions

Unique indexes protect normalized emails, the primary doctor, patient numbers, daily visit tokens, invoice numbers, batch numbers, and master names. Validate request data with Zod at the boundary and schema rules again in Mongoose. Use `active` flags for master records and archive patients. Preserve issued prescription and invoice snapshots when master values later change.

Money is integer paise, validated as safe integers. Quantities use bounded numeric fields. Token allocation, stock dispensing, and payment updates run through `withMongoTransaction`. MongoDB transaction support requires an Atlas replica set or another replica set. A standalone MongoDB instance cannot satisfy this requirement. Run `npm run db:verify-transactions` with the target `MONGODB_URI` to exercise an audit insert/delete that leaves no committed probe record.

Daily token keys are `YYYY-MM-DD` strings calculated in `CLINIC_TIMEZONE`; event instants are stored as UTC dates and formatted in the clinic timezone. Use separate databases for local development, automated tests, and production.

## Authentication, privacy, and operations

Auth.js Credentials validates email/password with Zod, checks bcrypt hashes, and issues short-lived JWT sessions. Account creation is operator-only. Environment values are validated server-side. Audit logs contain only constrained metadata, while general logs avoid database error messages and patient data.

Restrict Atlas network access and use least-privilege database credentials. Store `MONGODB_URI` and `AUTH_SECRET` as server-side deployment secrets. Schedule backups and verify restore procedures. The current single-clinic design leaves room for later clinic scoping; IPD is not part of this release.
