# Phase 7 SQL Server Express Live Validation

> **Overall Status:** **BLOCKED / PENDING** — SQL Server Express (`MSSQL$SQLEXPRESS`) and `sqlcmd` are NOT installed in this environment. No live database connections, migrations, transactions, or concurrency tests were executed.

## Validation Checklist (Execute on Target Host)

1. Verify SQL Server Express service is running and `sqlcmd -S localhost\SQLEXPRESS -E -Q "SELECT @@VERSION;"` succeeds.
2. Create an isolated test database `ClinicAcceptanceTest` (never run destructive tests on production data).
3. Run:
   ```powershell
   $env:SQLSERVER_HOST = "localhost"
   $env:SQLSERVER_INSTANCE = "SQLEXPRESS"
   $env:SQLSERVER_DATABASE = "ClinicAcceptanceTest"
   npm.cmd run db:status
   npm.cmd run db:migrate
   npm.cmd run db:status
   ```
4. Confirm `dbo.SchemaMigrations` contains rows `001` through `007` with matching SHA-256 checksums.
5. Verify concurrent OPD token allocation (`HOLDLOCK`), IPD bed allocation (`UPDLOCK`/`ROWLOCK`), filtered unique indexes (`UX_IpdAdmissions_ActivePatient`, `UX_IpdAdmissions_ActiveBed`, `UX_IpdMar_AdministeredSchedule`, `UX_IpdCharges_IdempotencyKey`), inventory deduction rollback, and integer-paise billing/partial-payment integrity.
6. Run live Playwright E2E with `$env:RUN_LIVE_E2E = "1"`.

## Observed Result in Current Environment

- **SQL Server Version:** Not available (not installed).
- **Migrations `001`–`007` Executed:** **No (PENDING)**.
- **Live Transaction / Concurrency Tests:** **Not executed (PENDING)**.
