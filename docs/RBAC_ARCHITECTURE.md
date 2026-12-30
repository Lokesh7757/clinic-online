# RBAC Architecture (CLINIC-102)

Server-side Role-Based Access Control (RBAC) for **Clinic Desk** (`E:\clinic`, SQL Server `ClinicManagement`).

## 1. Core Principles

- **Server-side enforcement is authoritative.** Every protected API route checks live permissions loaded from SQL Server via `requirePermission()` or `requireAnyPermission()`. Frontend sidebar filtering (`canViewNavItem()`) is UX-only.
- **No stale JWT role claims.** `src/auth.ts` continues to issue 8-hour JWT sessions containing only user identity (`id`, `email`, `name`). `getAuthorizedUserContext()` queries `dbo.Users`, `dbo.UserRoles`, `dbo.Roles`, `dbo.RolePermissions`, and `dbo.Permissions` live on each protected request.
- **Immediate deactivation enforcement.** Setting `dbo.Users.Active = 0` immediately rejects requests with `403 ACCOUNT_DEACTIVATED`.
- **Self-role modification blocked.** `assertCanModifyUserRoles()` prevents any user—including `SUPER_ADMIN`—from modifying their own roles (`403 SELF_ROLE_CHANGE_FORBIDDEN`).
- **Pre-migration fallback.** Only on SQL Error `208` (invalid object name, before Migration `011` is applied), `getAuthorizedUserContext()` falls back to legacy `IsPrimaryDoctor = 1` → `DOCTOR`.

## 2. Role Definitions

| Role Code | Name | Purpose |
| --- | --- | --- |
| `SUPER_ADMIN` | Super Admin | Full clinic administration, settings, and user/role management. |
| `DOCTOR` | Doctor | Clinical consultations, vitals, diagnoses, prescriptions, and masters. |
| `RECEPTIONIST` | Receptionist | Patient registration, OPD queue, invoice creation, and payment collection. |
| `PHARMACIST` | Pharmacist | Medicine inventory, purchases, stock adjustments, dispensing, and return requests. |
| `ACCOUNTANT` | Accountant | Billing, payments, refunds, invoice voids, cash closing, and financial reports. |

## 3. Permission Naming Convention

Permissions use `<module>.<action>` in lowercase:
- `dashboard.view`
- `patients.view`, `patients.create`, `patients.update`, `patients.archive`
- `opd.view`, `opd.manage`
- `consultations.view`, `consultations.manage`
- `prescriptions.view`, `prescriptions.manage`
- `masters.view`, `masters.manage`
- `inventory.view`, `inventory.manage`, `inventory.adjust`
- `dispensing.view`, `dispensing.create`, `dispensing.return`, `dispensing.return_approve`
- `billing.view`, `billing.create`, `billing.payment`, `billing.refund`, `billing.void`, `billing.cash_close`
- `reports.view`
- `settings.manage`
- `users.manage`

## 4. Database Schema & Relationships (Migration `011`)

File: `database/migrations/011_rbac_roles_and_permissions.sql` (forward-only, idempotent, **not executed automatically**).

- `dbo.Users` (existing, unchanged)
- `dbo.Roles` (`RoleId` PK, `RoleCode` UNIQUE, `RoleName`, `Description`, `IsSystem`, `IsActive`)
- `dbo.Permissions` (`PermissionId` PK, `PermissionCode` UNIQUE, `Module`, `Description`)
- `dbo.RolePermissions` (`RoleId`, `PermissionId` composite PK → `dbo.Roles`, `dbo.Permissions`)
- `dbo.UserRoles` (`UserId`, `RoleId` composite PK → `dbo.Users`, `dbo.Roles`, `AssignedByUserId`)
- `dbo.RbacAuditLogs` (`AuditId` PK, `ActorUserId`, `TargetUserId`, `Action`, `Details`, `CreatedAt`)

Existing users with `IsPrimaryDoctor = 1` and no row in `dbo.UserRoles` are seeded as `DOCTOR` when Migration `011` runs.

## 5. Protected API Routes & New RBAC Endpoints

### Existing Sensitive Routes Guarded
- `POST /api/billing/invoices/[id]/payments` → `billing.payment`
- `POST /api/billing/invoices/[id]/refunds` → `billing.refund`
- `POST /api/billing/invoices/[id]/void` → `billing.void`
- `POST /api/billing/invoices/[id]/void-audited` → `billing.void`
- `GET /api/billing/invoices/[id]/audit` → `billing.view`
- `GET /api/billing/cash-closing` → `billing.view`
- `POST /api/billing/cash-closing` → `billing.cash_close`
- `POST /api/billing/expenses` → `billing.cash_close`
- `GET /api/billing/ledger` → `billing.view`
- `GET /api/billing/reports/[type]` → `billing.view`
- `GET /api/dispensing` → `dispensing.view`
- `POST /api/dispensing/confirm` → `dispensing.create`
- `GET /api/dispensing/returns` → `dispensing.view`
- `POST /api/dispensing/returns` → `dispensing.return`
- `POST /api/dispensing/returns/[id]/approve` → `dispensing.return_approve`
- `POST /api/inventory/adjustments` → `inventory.adjust`
- `POST /api/inventory/purchases/[id]/confirm` → `inventory.manage`

### New RBAC Management Routes
- `GET /api/rbac/me` — returns live `{ id, name, email, active, roles, permissions }` via `requireUser()`.
- `GET /api/rbac/roles` — lists all roles and their assigned permissions (`users.manage`).
- `PUT /api/rbac/users/[userId]/roles` — replaces a user's roles inside a `SERIALIZABLE` SQL transaction (`users.manage`, blocks self-role modification, logs to `dbo.RbacAuditLogs`).

## 6. Usage Example

```ts
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";

export async function POST(request: Request) {
  try {
    const user = await requirePermission("billing.refund");
    // user.id, user.roles, user.permissions are loaded live from SQL Server
    return Response.json({ ok: true, actorId: user.id });
  } catch (error) {
    return errorResponse(error);
  }
}
```

## 7. Migration & Rollback Instructions

**Before applying Migration `011`:**
1. Take a verified SQL Server backup of `ClinicManagement`.
2. Review and execute `database/migrations/011_rbac_roles_and_permissions.sql` against `ClinicManagement` using SSMS or `sqlcmd`.
3. Assign `SUPER_ADMIN` to at least one trusted administrator account via SQL before restricting `users.manage` access.

**Rollback (only after backup):**
```sql
DROP TABLE IF EXISTS dbo.RbacAuditLogs;
DROP TABLE IF EXISTS dbo.UserRoles;
DROP TABLE IF EXISTS dbo.RolePermissions;
DROP TABLE IF EXISTS dbo.Permissions;
DROP TABLE IF EXISTS dbo.Roles;
DELETE FROM dbo.SchemaMigrations WHERE Version = '011';
```

## 8. Running Focused Tests

```powershell
cd E:\clinic
npx vitest run src/lib/rbac.test.ts
```
