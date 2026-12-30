import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { isValidBigIntId } from "@/modules/patients/schemas";

export const MASTER_CATEGORIES = [
  "medicines",
  "diseases",
  "symptoms",
  "dosages",
  "frequencies",
  "routes",
  "food-instructions",
] as const;

export type MasterCategory = (typeof MASTER_CATEGORIES)[number];

export const MEDICINE_CATEGORIES = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Injection",
  "Drops",
  "Ointment",
  "Cream",
  "Inhaler",
  "Powder",
  "Other",
] as const;

export const DOSAGE_FORMS = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Suspension",
  "Injection",
  "Drops",
  "Cream",
  "Ointment",
  "Gel",
  "Spray",
  "Other",
] as const;

export interface MasterRecord {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  // Medicine-specific
  genericName?: string | null;
  brandName?: string | null;
  category?: string | null;
  strength?: string | null;
  form?: string | null;
  defaultRoute?: string | null;
  manufacturer?: string | null;
  // Disease-specific
  icdCode?: string | null;
  // Ordered reference masters
  displayOrder?: number;
}

export interface MasterCounts {
  medicines: { active: number; inactive: number; total: number };
  diseases: { active: number; inactive: number; total: number };
  symptoms: { active: number; inactive: number; total: number };
  dosages: { active: number; inactive: number; total: number };
  frequencies: { active: number; inactive: number; total: number };
  routes: { active: number; inactive: number; total: number };
  "food-instructions": { active: number; inactive: number; total: number };
}

export function isMasterCategory(value: string): value is MasterCategory {
  return (MASTER_CATEGORIES as readonly string[]).includes(value);
}

function nullableTrim(max: number) {
  return z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null));
}

export const medicineSchema = z.object({
  name: z.string().trim().min(1, "Medicine name is required.").max(180),
  genericName: nullableTrim(180),
  brandName: nullableTrim(180),
  category: nullableTrim(60),
  strength: nullableTrim(60),
  form: nullableTrim(60),
  defaultRoute: nullableTrim(80),
  manufacturer: nullableTrim(160),
  description: nullableTrim(1000),
});

export const diseaseSchema = z.object({
  name: z.string().trim().min(1, "Disease name is required.").max(160),
  icdCode: nullableTrim(20),
  description: nullableTrim(1000),
});

export const symptomSchema = z.object({
  name: z.string().trim().min(1, "Symptom name is required.").max(160),
  description: nullableTrim(1000),
});

export const orderedRefSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  description: nullableTrim(500),
  displayOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const toggleStatusSchema = z.object({
  active: z.boolean(),
});

export function validateMasterPayload(category: MasterCategory, rawInput: unknown) {
  switch (category) {
    case "medicines":
      return medicineSchema.parse(rawInput);
    case "diseases":
      return diseaseSchema.parse(rawInput);
    case "symptoms":
      return symptomSchema.parse(rawInput);
    default:
      return orderedRefSchema.parse(rawInput);
  }
}

interface TableMeta {
  table: string;
  pk: string;
  hasDisplayOrder: boolean;
}

const TABLE_MAP: Record<MasterCategory, TableMeta> = {
  medicines: { table: "dbo.Medicines", pk: "MedicineId", hasDisplayOrder: false },
  diseases: { table: "dbo.Diseases", pk: "DiseaseId", hasDisplayOrder: false },
  symptoms: { table: "dbo.Symptoms", pk: "SymptomId", hasDisplayOrder: false },
  dosages: { table: "dbo.DosageMasters", pk: "DosageId", hasDisplayOrder: true },
  frequencies: { table: "dbo.FrequencyMasters", pk: "FrequencyId", hasDisplayOrder: true },
  routes: { table: "dbo.RouteMasters", pk: "RouteId", hasDisplayOrder: true },
  "food-instructions": {
    table: "dbo.FoodInstructionMasters",
    pk: "FoodInstructionId",
    hasDisplayOrder: true,
  },
};

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return value.toISOString();
}

function handleMasterSqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const err = error as { number?: number; message?: string };
  if (err?.number === 208 || err?.number === 207) {
    throw new AppError(
      "Masters tables or columns are not installed yet. Run database/migrations/006_complete_clinic_masters.sql on ClinicManagement.",
      "MASTERS_SCHEMA_MISSING",
      503,
    );
  }
  if (err?.number === 2627 || err?.number === 2601) {
    throw new AppError("A record with this name already exists.", "DUPLICATE_MASTER", 409);
  }
  throw error;
}

function mapRow(category: MasterCategory, row: Record<string, unknown>): MasterRecord {
  const base: MasterRecord = {
    id: String(row.Id),
    name: String(row.Name ?? ""),
    description: (row.Description as string | null) ?? null,
    active: Boolean(row.Active),
    createdAt: toIso(row.CreatedAt as Date | string | null),
    updatedAt: toIso(row.UpdatedAt as Date | string | null),
  };

  if (category === "medicines") {
    return {
      ...base,
      genericName: (row.GenericName as string | null) ?? null,
      brandName: (row.BrandName as string | null) ?? null,
      category: (row.Category as string | null) ?? null,
      strength: (row.Strength as string | null) ?? null,
      form: (row.Form as string | null) ?? null,
      defaultRoute: (row.DefaultRoute as string | null) ?? null,
      manufacturer: (row.Manufacturer as string | null) ?? null,
    };
  }
  if (category === "diseases") {
    return { ...base, icdCode: (row.IcdCode as string | null) ?? null };
  }
  if (TABLE_MAP[category].hasDisplayOrder) {
    return { ...base, displayOrder: Number(row.DisplayOrder ?? 0) };
  }
  return base;
}

export async function getMasterCounts(): Promise<MasterCounts> {
  const pool = await connectSQLServer();
  const counts: MasterCounts = {
    medicines: { active: 0, inactive: 0, total: 0 },
    diseases: { active: 0, inactive: 0, total: 0 },
    symptoms: { active: 0, inactive: 0, total: 0 },
    dosages: { active: 0, inactive: 0, total: 0 },
    frequencies: { active: 0, inactive: 0, total: 0 },
    routes: { active: 0, inactive: 0, total: 0 },
    "food-instructions": { active: 0, inactive: 0, total: 0 },
  };

  for (const cat of MASTER_CATEGORIES) {
    const meta = TABLE_MAP[cat];
    try {
      const res = await pool.request().query<{ ActiveCount: number; InactiveCount: number }>(`
        SELECT
          SUM(CASE WHEN Active = 1 THEN 1 ELSE 0 END) AS ActiveCount,
          SUM(CASE WHEN Active = 0 THEN 1 ELSE 0 END) AS InactiveCount
        FROM ${meta.table};
      `);
      const active = Number(res.recordset[0]?.ActiveCount ?? 0);
      const inactive = Number(res.recordset[0]?.InactiveCount ?? 0);
      counts[cat] = { active, inactive, total: active + inactive };
    } catch {
      counts[cat] = { active: 0, inactive: 0, total: 0 };
    }
  }

  return counts;
}

export async function listMasterRecords(
  category: MasterCategory,
  options: {
    search?: string;
    status?: string;
    medicineCategory?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<{ items: MasterRecord[]; total: number; page: number; pageSize: number }> {
  const meta = TABLE_MAP[category];
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 20));
  const offset = (page - 1) * pageSize;

  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    const conditions: string[] = [];

    const search = (options.search ?? "").trim().slice(0, 100);
    if (search) {
      req.input("search", sql.NVarChar(120), `%${search}%`);
      if (category === "medicines") {
        conditions.push(
          "(Name LIKE @search OR GenericName LIKE @search OR BrandName LIKE @search)",
        );
      } else if (category === "diseases") {
        conditions.push("(Name LIKE @search OR IcdCode LIKE @search)");
      } else {
        conditions.push("Name LIKE @search");
      }
    }

    if (options.status === "active") {
      conditions.push("Active = 1");
    } else if (options.status === "inactive") {
      conditions.push("Active = 0");
    }

    if (category === "medicines" && options.medicineCategory?.trim()) {
      req.input("medCategory", sql.NVarChar(60), options.medicineCategory.trim());
      conditions.push("Category = @medCategory");
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const orderBy = meta.hasDisplayOrder ? "ORDER BY DisplayOrder ASC, Name ASC" : "ORDER BY Name ASC";

    const extraCols =
      category === "medicines"
        ? "GenericName, BrandName, Category, Strength, Form, DefaultRoute, Manufacturer,"
        : category === "diseases"
          ? "IcdCode,"
          : meta.hasDisplayOrder
            ? "DisplayOrder,"
            : "";

    const countRes = await req.query<{ Total: number }>(`
      SELECT COUNT(1) AS Total FROM ${meta.table} ${where};
    `);
    const total = Number(countRes.recordset[0]?.Total ?? 0);

    req.input("offset", sql.Int, offset).input("pageSize", sql.Int, pageSize);

    const listRes = await req.query<Record<string, unknown>>(`
      SELECT
        CONVERT(NVARCHAR(32), ${meta.pk}) AS Id,
        Name,
        ${extraCols}
        Description,
        Active,
        CreatedAt,
        UpdatedAt
      FROM ${meta.table}
      ${where}
      ${orderBy}
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
    `);

    return {
      items: listRes.recordset.map((row) => mapRow(category, row)),
      total,
      page,
      pageSize,
    };
  } catch (error) {
    handleMasterSqlError(error);
  }
}

export async function getMasterRecord(
  category: MasterCategory,
  id: string,
): Promise<MasterRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid master record identifier.", "INVALID_ID", 400);
  }
  const meta = TABLE_MAP[category];
  const extraCols =
    category === "medicines"
      ? "GenericName, BrandName, Category, Strength, Form, DefaultRoute, Manufacturer,"
      : category === "diseases"
        ? "IcdCode,"
        : meta.hasDisplayOrder
          ? "DisplayOrder,"
          : "";

  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("id", sql.BigInt, id)
      .query<Record<string, unknown>>(`
        SELECT
          CONVERT(NVARCHAR(32), ${meta.pk}) AS Id,
          Name,
          ${extraCols}
          Description,
          Active,
          CreatedAt,
          UpdatedAt
        FROM ${meta.table}
        WHERE ${meta.pk} = @id;
      `);

    const row = res.recordset[0];
    if (!row) {
      throw new AppError("Record not found.", "NOT_FOUND", 404);
    }
    return mapRow(category, row);
  } catch (error) {
    handleMasterSqlError(error);
  }
}

async function assertNoDuplicateName(
  pool: sql.ConnectionPool,
  category: MasterCategory,
  name: string,
  excludeId?: string,
) {
  const meta = TABLE_MAP[category];
  const req = pool.request().input("name", sql.NVarChar(200), name.trim().toLowerCase());
  let excludeClause = "";
  if (excludeId && isValidBigIntId(excludeId)) {
    req.input("excludeId", sql.BigInt, excludeId);
    excludeClause = `AND ${meta.pk} <> @excludeId`;
  }
  const check = await req.query<{ Id: string }>(`
    SELECT TOP (1) CONVERT(NVARCHAR(32), ${meta.pk}) AS Id
    FROM ${meta.table}
    WHERE LOWER(LTRIM(RTRIM(Name))) = @name ${excludeClause};
  `);
  if (check.recordset[0]) {
    throw new AppError(
      `A record named "${name.trim()}" already exists.`,
      "DUPLICATE_MASTER",
      409,
    );
  }
}

export async function createMasterRecord(
  category: MasterCategory,
  rawInput: unknown,
  actorUserId?: string,
): Promise<MasterRecord> {
  const parsed = validateMasterPayload(category, rawInput);
  const meta = TABLE_MAP[category];
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    await assertNoDuplicateName(pool, category, parsed.name);

    const req = pool
      .request()
      .input("name", sql.NVarChar(180), parsed.name)
      .input("description", sql.NVarChar(1000), parsed.description)
      .input("userId", sql.BigInt, userIdVal);

    let newId = "";
    if (category === "medicines") {
      const m = parsed as z.infer<typeof medicineSchema>;
      req
        .input("genericName", sql.NVarChar(180), m.genericName)
        .input("brandName", sql.NVarChar(180), m.brandName)
        .input("category", sql.NVarChar(60), m.category)
        .input("strength", sql.NVarChar(60), m.strength)
        .input("form", sql.NVarChar(60), m.form)
        .input("defaultRoute", sql.NVarChar(80), m.defaultRoute)
        .input("manufacturer", sql.NVarChar(160), m.manufacturer);

      const res = await req.query<{ Id: string }>(`
        INSERT INTO dbo.Medicines (
          Name, GenericName, BrandName, Category, Strength, Form,
          DefaultRoute, Manufacturer, Description, Active, CreatedByUserId, UpdatedByUserId
        )
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.MedicineId) AS Id
        VALUES (
          @name, @genericName, @brandName, @category, @strength, @form,
          @defaultRoute, @manufacturer, @description, 1, @userId, @userId
        );
      `);
      newId = String(res.recordset[0]!.Id);
    } else if (category === "diseases") {
      const d = parsed as z.infer<typeof diseaseSchema>;
      req.input("icdCode", sql.NVarChar(20), d.icdCode);
      const res = await req.query<{ Id: string }>(`
        INSERT INTO dbo.Diseases (Name, IcdCode, Description, Active, CreatedByUserId, UpdatedByUserId)
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.DiseaseId) AS Id
        VALUES (@name, @icdCode, @description, 1, @userId, @userId);
      `);
      newId = String(res.recordset[0]!.Id);
    } else if (category === "symptoms") {
      const res = await req.query<{ Id: string }>(`
        INSERT INTO dbo.Symptoms (Name, Description, Active, CreatedByUserId, UpdatedByUserId)
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.SymptomId) AS Id
        VALUES (@name, @description, 1, @userId, @userId);
      `);
      newId = String(res.recordset[0]!.Id);
    } else {
      const o = parsed as z.infer<typeof orderedRefSchema>;
      req.input("displayOrder", sql.Int, o.displayOrder);
      const res = await req.query<{ Id: string }>(`
        INSERT INTO ${meta.table} (Name, Description, DisplayOrder, Active, CreatedByUserId, UpdatedByUserId)
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.${meta.pk}) AS Id
        VALUES (@name, @description, @displayOrder, 1, @userId, @userId);
      `);
      newId = String(res.recordset[0]!.Id);
    }

    return getMasterRecord(category, newId);
  } catch (error) {
    handleMasterSqlError(error);
  }
}

export async function updateMasterRecord(
  category: MasterCategory,
  id: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<MasterRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid master record identifier.", "INVALID_ID", 400);
  }
  const parsed = validateMasterPayload(category, rawInput);
  const meta = TABLE_MAP[category];
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    await assertNoDuplicateName(pool, category, parsed.name, id);

    const req = pool
      .request()
      .input("id", sql.BigInt, id)
      .input("name", sql.NVarChar(180), parsed.name)
      .input("description", sql.NVarChar(1000), parsed.description)
      .input("userId", sql.BigInt, userIdVal);

    let updated = 0;
    if (category === "medicines") {
      const m = parsed as z.infer<typeof medicineSchema>;
      req
        .input("genericName", sql.NVarChar(180), m.genericName)
        .input("brandName", sql.NVarChar(180), m.brandName)
        .input("category", sql.NVarChar(60), m.category)
        .input("strength", sql.NVarChar(60), m.strength)
        .input("form", sql.NVarChar(60), m.form)
        .input("defaultRoute", sql.NVarChar(80), m.defaultRoute)
        .input("manufacturer", sql.NVarChar(160), m.manufacturer);
      const res = await req.query(`
        UPDATE dbo.Medicines
        SET Name = @name, GenericName = @genericName, BrandName = @brandName,
            Category = @category, Strength = @strength, Form = @form,
            DefaultRoute = @defaultRoute, Manufacturer = @manufacturer,
            Description = @description, UpdatedByUserId = @userId, UpdatedAt = SYSUTCDATETIME()
        WHERE MedicineId = @id;
      `);
      updated = res.rowsAffected[0] ?? 0;
    } else if (category === "diseases") {
      const d = parsed as z.infer<typeof diseaseSchema>;
      req.input("icdCode", sql.NVarChar(20), d.icdCode);
      const res = await req.query(`
        UPDATE dbo.Diseases
        SET Name = @name, IcdCode = @icdCode, Description = @description,
            UpdatedByUserId = @userId, UpdatedAt = SYSUTCDATETIME()
        WHERE DiseaseId = @id;
      `);
      updated = res.rowsAffected[0] ?? 0;
    } else if (category === "symptoms") {
      const res = await req.query(`
        UPDATE dbo.Symptoms
        SET Name = @name, Description = @description,
            UpdatedByUserId = @userId, UpdatedAt = SYSUTCDATETIME()
        WHERE SymptomId = @id;
      `);
      updated = res.rowsAffected[0] ?? 0;
    } else {
      const o = parsed as z.infer<typeof orderedRefSchema>;
      req.input("displayOrder", sql.Int, o.displayOrder);
      const res = await req.query(`
        UPDATE ${meta.table}
        SET Name = @name, Description = @description, DisplayOrder = @displayOrder,
            UpdatedByUserId = @userId, UpdatedAt = SYSUTCDATETIME()
        WHERE ${meta.pk} = @id;
      `);
      updated = res.rowsAffected[0] ?? 0;
    }

    if (updated === 0) {
      throw new AppError("Record not found.", "NOT_FOUND", 404);
    }

    return getMasterRecord(category, id);
  } catch (error) {
    handleMasterSqlError(error);
  }
}

export async function toggleMasterStatus(
  category: MasterCategory,
  id: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<MasterRecord> {
  if (!isValidBigIntId(id)) {
    throw new AppError("Invalid master record identifier.", "INVALID_ID", 400);
  }
  const { active } = toggleStatusSchema.parse(rawInput);
  const meta = TABLE_MAP[category];
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("id", sql.BigInt, id)
      .input("active", sql.Bit, active ? 1 : 0)
      .input("userId", sql.BigInt, userIdVal)
      .query(`
        UPDATE ${meta.table}
        SET Active = @active, UpdatedByUserId = @userId, UpdatedAt = SYSUTCDATETIME()
        WHERE ${meta.pk} = @id;
      `);

    if ((res.rowsAffected[0] ?? 0) === 0) {
      throw new AppError("Record not found.", "NOT_FOUND", 404);
    }

    return getMasterRecord(category, id);
  } catch (error) {
    handleMasterSqlError(error);
  }
}
