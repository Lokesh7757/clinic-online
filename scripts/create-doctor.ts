import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { hash } from "bcryptjs";
import sql from "mssql/msnodesqlv8";

function hiddenInput(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || !stdin.setRawMode) {
      reject(new Error("Run this command in an interactive terminal to enter the password without echo."));
      return;
    }

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
    };

    const onData = (key: string) => {
      if (key === "\u0003") {
        cleanup();
        reject(new Error("Cancelled."));
        return;
      }
      if (key === "\r" || key === "\n") {
        cleanup();
        resolve(value);
        return;
      }
      if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
        return;
      }
      if (key >= " ") {
        value += key;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  const { connectSQLServer } = await import("../src/lib/sqlserver");
  const pool = await connectSQLServer();
  const readline = createInterface({ input: stdin, output: stdout });
  let transaction: InstanceType<typeof sql.Transaction> | null = null;

  try {
    const existingCheck = await pool.request().query<{ ExistsFlag: number }>(`
      SELECT TOP (1) 1 AS ExistsFlag
      FROM dbo.Users
      WHERE IsPrimaryDoctor = 1;
    `);

    if (existingCheck.recordset.length > 0) {
      throw new Error("A primary doctor account already exists.");
    }

    const name = (await readline.question("Doctor name: ")).trim();
    const email = (await readline.question("Doctor email: ")).trim().toLowerCase();
    readline.close();

    if (!name || name.length > 120) {
      throw new Error("A valid doctor name (1-120 characters) is required.");
    }

    if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
      throw new Error("A valid doctor email (up to 254 characters) is required.");
    }

    const password = await hiddenInput("Password (12+ characters, max 72 UTF-8 bytes): ");

    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Password must be at least 12 characters and no more than 72 UTF-8 bytes.");
    }

    const confirmation = await hiddenInput("Confirm password: ");
    if (password !== confirmation) {
      throw new Error("Passwords do not match.");
    }

    const passwordHash = await hash(password, 12);

    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const txPrimaryCheck = await new sql.Request(transaction).query<{ ExistsFlag: number }>(`
      SELECT TOP (1) 1 AS ExistsFlag
      FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)
      WHERE IsPrimaryDoctor = 1;
    `);

    if (txPrimaryCheck.recordset.length > 0) {
      throw new Error("A primary doctor account already exists.");
    }

    const txEmailCheck = await new sql.Request(transaction)
      .input("email", sql.NVarChar(254), email)
      .query<{ ExistsFlag: number }>(`
        SELECT TOP (1) 1 AS ExistsFlag
        FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)
        WHERE Email = @email;
      `);

    if (txEmailCheck.recordset.length > 0) {
      throw new Error("An account with this email already exists.");
    }

    const inserted = await new sql.Request(transaction)
      .input("name", sql.NVarChar(120), name)
      .input("email", sql.NVarChar(254), email)
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .input("active", sql.Bit, 1)
      .input("isPrimaryDoctor", sql.Bit, 1)
      .query<{ UserId: string }>(`
        INSERT INTO dbo.Users (
          Name,
          Email,
          PasswordHash,
          Active,
          IsPrimaryDoctor,
          CreatedAt,
          UpdatedAt
        )
        OUTPUT CAST(INSERTED.UserId AS VARCHAR(20)) AS UserId
        VALUES (
          @name,
          @email,
          @passwordHash,
          @active,
          @isPrimaryDoctor,
          SYSUTCDATETIME(),
          SYSUTCDATETIME()
        );
      `);

    await transaction.commit();
    transaction = null;

    const userId = inserted.recordset[0]?.UserId ?? "unknown";
    stdout.write(`Primary doctor account created (UserId: ${userId}, Email: ${email}).\n`);
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Preserve the original provisioning error.
      }
    }
    throw error;
  } finally {
    readline.close();
    await pool.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Account provisioning failed.";
  console.error(message);
  process.exitCode = 1;
});
