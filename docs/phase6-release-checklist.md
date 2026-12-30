# Phase 6 Release Candidate Checklist (Clean Windows Machine)

## Pre-Release Verification

- [x] `npm.cmd run typecheck` passes (0 errors)
- [x] `npm.cmd run lint` passes (0 errors, 0 warnings)
- [x] `npm.cmd test` passes (offline unit + integration tests)
- [ ] `npm.cmd run build` verified
- [ ] Place SIL OFL 1.1 Noto Sans / Devanagari / Kannada `.woff2` files into `public/fonts/`
- [ ] Install SQL Server Express + `sqlcmd` on clean Windows 10/11 x64 test machine
- [ ] Execute migrations `001`–`007` via `npm.cmd run db:migrate` & verify with `npm.cmd run db:status`
- [ ] Execute `deploy\windows\install-clinic.ps1` and verify `C:\ProgramData\ClinicManagement\{data,attachments,backups,logs,config}`
- [ ] Execute `deploy\windows\backup-daily.ps1` and test `deploy\windows\restore-clinic.ps1` on isolated DB
- [ ] Verify upgrade & uninstall preserve `C:\ProgramData\ClinicManagement\`
- [ ] Deploy separate Cloud Licensing Service with Ed25519 private key & HTTPS
- [ ] Run Playwright E2E with `RUN_LIVE_E2E=1`
- [ ] Complete manual A4 print QA for English, Hindi, Marathi, and Kannada
