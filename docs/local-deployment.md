# Local Deployment & LAN Readiness Guide

## Default Mode: Single-Computer Localhost Only

- `LAN_MODE_ENABLED=false` (default).
- `deploy/windows/start-clinic.ps1` binds Next.js to `127.0.0.1:3000`.
- SQL Server Express listens locally only; never expose TCP `1433` to the public internet.

## Optional Future LAN Mode (Do Not Enable by Default)

Before enabling multi-computer clinic LAN access:
1. Configure a trusted internal **HTTPS reverse proxy** (required for `secure: true` session cookies and encrypted clinical traffic).
2. Restrict Windows Firewall rules to the clinic's private subnet only.
3. Keep SQL Server Express inaccessible from client workstations (only the Next.js server talks to SQL Server).
4. Review concurrent session and rate-limiter behavior (`InMemoryRateLimiter` assumes single Node.js instance).
5. Provision separate named accounts for each doctor and receptionist — never share logins.
