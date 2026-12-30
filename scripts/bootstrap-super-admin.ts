import "dotenv/config";
import { hash } from "bcryptjs";
import sql from "mssql/msnodesqlv8";
import { connectLicensingSQLServer } from "../src/lib/licensing-sqlserver";

/**
 * Controlled Super Admin bootstrap script.
 * Reads credentials strictly from environment variables — never hardcode production secrets.
 *
 * Usage:
 *   $env:BOOTSTRAP_ADMIN_NAME="Clinic Desk Owner"
 *   $env:BOOTSTRAP_ADMIN_EMAIL="admin@example.com"
 *   $env:BOOTSTRAP_ADMIN_PASSWORD="<strong-password-min-12-chars>"
 *   npx tsx scripts/bootstrap-super-admin.ts
 */
async function main() {
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error("BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and BOOTSTRAP_ADMIN_PASSWORD are required.");
  }
  if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must be between 12 characters and 72 UTF-8 bytes.");
  }

  const passwordHash = await hash(password, 12);
  const pool = await connectLicensingSQLServer();

  const existing = await pool
    .request()
    .input("email", sql.NVarChar(254), email)
    .query<{ AdminUserId: string }>(`SELECT TOP (1) CAST(AdminUserId AS VARCHAR(20)) AS AdminUserId FROM dbo.AdminUsers WHERE Email = @email;`);

  if (existing.recordset.length > 0) {
    console.log("Super Admin account with that email already exists. No changes made.");
    return;
  }

  await pool
    .request()
    .input("name", sql.NVarChar(120), name)
    .input("email", sql.NVarChar(254), email)
    .input("passwordHash", sql.NVarChar(255), passwordHash)
    .query(`
      INSERT INTO dbo.AdminUsers (Name, Email, PasswordHash, Role, Active, CreatedAt, UpdatedAt)
      VALUES (@name, @email, @passwordHash, 'SUPER_ADMIN', 1, SYSUTCDATETIME(), SYSUTCDATETIME());
    `);

  console.log("Super Admin account provisioned successfully.");
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Bootstrap failed.");
    process.exit(1);
  });
