import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { isValidBigIntId } from "@/modules/patients/schemas";

export const PURCHASE_STATUSES = ["DRAFT", "RECEIVED", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["PENDING", "PARTIAL", "PAID"] as const;
export const ADJUSTMENT_TYPES = [
  "STOCK_ADJUSTMENT_IN",
  "STOCK_ADJUSTMENT_OUT",
  "EXPIRED_WRITE_OFF",
  "DAMAGED_WRITE_OFF",
  "SUPPLIER_RETURN",
] as const;

export type ExpiryBucket = "EXPIRED" | "EXPIRING_30" | "EXPIRING_60" | "EXPIRING_90" | "SAFE";
export type StockStatus = "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";

export function classifyExpiryBucket(expiryDateIso: string, now: Date = new Date()): ExpiryBucket {
  const expiryMs = new Date(`${expiryDateIso.slice(0, 10)}T23:59:59.999Z`).getTime();
  const diffDays = (expiryMs - now.getTime()) / 86_400_000;
  if (diffDays < 0) return "EXPIRED";
  if (diffDays <= 30) return "EXPIRING_30";
  if (diffDays <= 60) return "EXPIRING_60";
  if (diffDays <= 90) return "EXPIRING_90";
  return "SAFE";
}

export function classifyStockStatus(availableQty: number, minStockLevel: number): StockStatus {
  if (availableQty <= 0) return "OUT_OF_STOCK";
  if (availableQty <= minStockLevel) return "LOW_STOCK";
  return "IN_STOCK";
}

export interface PurchaseLineCalcInput {
  purchasedQuantity: number;
  freeQuantity: number;
  purchaseRatePaise: number;
  discountPaise: number;
  taxRate: number;
}

/**
 * Server-side integer-paise calculation for purchase lines & totals.
 * Never trusts browser-computed totals.
 */
export function computePurchaseTotals(
  items: PurchaseLineCalcInput[],
  purchaseDiscountPaise = 0,
  otherChargesPaise = 0,
) {
  let subtotalPaise = 0;
  let itemTaxPaise = 0;

  const computedLines = items.map((item) => {
    const receivedQuantity = item.purchasedQuantity + item.freeQuantity;
    const grossPaise = item.purchasedQuantity * item.purchaseRatePaise;
    const netBeforeTax = Math.max(0, grossPaise - item.discountPaise);
    const taxAmountPaise = Math.round((netBeforeTax * item.taxRate) / 100);
    const lineTotalPaise = netBeforeTax + taxAmountPaise;
    subtotalPaise += netBeforeTax;
    itemTaxPaise += taxAmountPaise;
    return {
      receivedQuantity,
      taxAmountPaise,
      lineTotalPaise,
    };
  });

  const safeDiscount = Math.max(0, Math.min(purchaseDiscountPaise, subtotalPaise));
  const safeOther = Math.max(0, otherChargesPaise);
  const grandTotalPaise = Math.max(0, subtotalPaise - safeDiscount + itemTaxPaise + safeOther);

  return {
    lines: computedLines,
    subtotalPaise,
    discountPaise: safeDiscount,
    taxPaise: itemTaxPaise,
    otherChargesPaise: safeOther,
    grandTotalPaise,
  };
}

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function nullableTrim(max: number) {
  return z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null));
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const supplierSchema = z.object({
  supplierName: z.string().trim().min(2, "Supplier name is required.").max(180),
  contactPerson: nullableTrim(120),
  mobileNumber: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null))
    .refine((v) => !v || /^[0-9+\-\s()]{7,20}$/.test(v), "Enter a valid mobile number."),
  alternatePhone: nullableTrim(32),
  email: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim().toLowerCase() : null))
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address."),
  gstin: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim().toUpperCase() : null))
    .refine((v) => !v || GSTIN_REGEX.test(v), "Invalid GSTIN format (15 alphanumeric characters)."),
  address: nullableTrim(500),
  city: nullableTrim(100),
  state: nullableTrim(100),
  pincode: nullableTrim(20),
  notes: nullableTrim(1000),
});

export const purchaseItemSchema = z.object({
  medicineId: z.string().refine(isValidBigIntId, "Select a valid medicine."),
  batchNumber: z.string().trim().min(1, "Batch number is required.").max(80),
  manufacturingDate: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null)),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must be YYYY-MM-DD."),
  purchasedQuantity: z.coerce.number().int().min(1).max(1_000_000),
  freeQuantity: z.coerce.number().int().min(0).max(1_000_000).default(0),
  purchaseRatePaise: z.coerce.number().int().min(0).max(100_000_000),
  sellingPricePaise: z.coerce.number().int().min(0).max(100_000_000),
  mrpPaise: z.coerce.number().int().min(0).max(100_000_000).optional().nullable(),
  discountPaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
  taxRate: z.coerce.number().min(0).max(100).default(0),
});

export const savePurchaseSchema = z.object({
  supplierId: z.string().refine(isValidBigIntId, "Select a valid supplier."),
  supplierInvoiceNumber: nullableTrim(80),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Purchase date must be YYYY-MM-DD."),
  invoiceDate: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : null)),
  paymentStatus: z.enum(PAYMENT_STATUSES).default("PENDING"),
  discountPaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
  otherChargesPaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
  notes: nullableTrim(1000),
  items: z.array(purchaseItemSchema).min(1, "Add at least one medicine line item.").max(100),
});

export const stockAdjustmentSchema = z.object({
  medicineId: z.string().refine(isValidBigIntId, "Select a valid medicine."),
  batchId: z.string().refine(isValidBigIntId, "Select a valid batch."),
  adjustmentType: z.enum(ADJUSTMENT_TYPES),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1.").max(1_000_000),
  reason: z.string().trim().min(3, "Adjustment reason is required.").max(500),
  notes: nullableTrim(1000),
});

function toDateOnly(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1]! : value;
  }
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, "0");
  const d = String(value.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toIso(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return value.toISOString();
}

function handleInventorySqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const err = error as { number?: number };
  if (err?.number === 208 || err?.number === 207) {
    throw new AppError(
      "Inventory tables are not installed yet. Run database/migrations/008_medicine_inventory_management.sql on ClinicManagement.",
      "INVENTORY_SCHEMA_MISSING",
      503,
    );
  }
  if (err?.number === 2627 || err?.number === 2601) {
    throw new AppError("A duplicate record already exists.", "DUPLICATE_RECORD", 409);
  }
  throw error;
}

export async function getInventoryOverview(search = "", stockStatus = "") {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    let where = "WHERE m.Active = 1";
    const trimmed = search.trim().slice(0, 100);
    if (trimmed) {
      req.input("search", sql.NVarChar(120), `%${trimmed}%`);
      where += " AND (m.Name LIKE @search OR m.GenericName LIKE @search OR m.BrandName LIKE @search)";
    }

    const res = await req.query<{
      MedicineId: string;
      Name: string;
      GenericName: string | null;
      BrandName: string | null;
      Strength: string | null;
      Form: string | null;
      Category: string | null;
      MinimumStockLevel: number;
      ReorderQuantity: number;
      AvailableQty: number;
      ExpiredQty: number;
      EarliestExpiry: Date | string | null;
      AvgPurchaseRatePaise: number;
      CurrentSellingPricePaise: number;
      PurchaseValuePaise: number;
      SellingValuePaise: number;
    }>(`
      SELECT
        CONVERT(NVARCHAR(32), m.MedicineId) AS MedicineId,
        m.Name,
        m.GenericName,
        m.BrandName,
        m.Strength,
        m.Form,
        m.Category,
        COALESCE(s.MinimumStockLevel, 10) AS MinimumStockLevel,
        COALESCE(s.ReorderQuantity, 20) AS ReorderQuantity,
        COALESCE(SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.AvailableQuantity ELSE 0 END), 0) AS AvailableQty,
        COALESCE(SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate < CONVERT(DATE, SYSUTCDATETIME()) THEN b.AvailableQuantity ELSE 0 END), 0) AS ExpiredQty,
        MIN(CASE WHEN b.IsActive = 1 AND b.AvailableQuantity > 0 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.ExpiryDate ELSE NULL END) AS EarliestExpiry,
        COALESCE(
          CASE WHEN SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.AvailableQuantity ELSE 0 END) > 0
            THEN SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN CAST(b.AvailableQuantity AS BIGINT) * b.PurchaseRatePaise ELSE 0 END)
                 / SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.AvailableQuantity ELSE 0 END)
            ELSE 0 END, 0
        ) AS AvgPurchaseRatePaise,
        COALESCE(MAX(CASE WHEN b.IsActive = 1 AND b.AvailableQuantity > 0 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.SellingPricePaise ELSE 0 END), 0) AS CurrentSellingPricePaise,
        COALESCE(SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN CAST(b.AvailableQuantity AS BIGINT) * b.PurchaseRatePaise ELSE 0 END), 0) AS PurchaseValuePaise,
        COALESCE(SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN CAST(b.AvailableQuantity AS BIGINT) * b.SellingPricePaise ELSE 0 END), 0) AS SellingValuePaise
      FROM dbo.Medicines m
      LEFT JOIN dbo.MedicineInventorySettings s ON s.MedicineId = m.MedicineId
      LEFT JOIN dbo.MedicineBatches b ON b.MedicineId = m.MedicineId
      ${where}
      GROUP BY m.MedicineId, m.Name, m.GenericName, m.BrandName, m.Strength, m.Form, m.Category, s.MinimumStockLevel, s.ReorderQuantity
      ORDER BY m.Name ASC;
    `);

    const allRows = res.recordset.map((r) => {
      const availableQty = Number(r.AvailableQty);
      const minStock = Number(r.MinimumStockLevel);
      return {
        medicineId: String(r.MedicineId),
        name: r.Name,
        genericName: r.GenericName,
        brandName: r.BrandName,
        strength: r.Strength,
        form: r.Form,
        category: r.Category,
        minimumStockLevel: minStock,
        reorderQuantity: Number(r.ReorderQuantity),
        availableQty,
        expiredQty: Number(r.ExpiredQty),
        earliestExpiry: r.EarliestExpiry ? toDateOnly(r.EarliestExpiry) : null,
        avgPurchaseRatePaise: Number(r.AvgPurchaseRatePaise),
        currentSellingPricePaise: Number(r.CurrentSellingPricePaise),
        purchaseValuePaise: Number(r.PurchaseValuePaise),
        sellingValuePaise: Number(r.SellingValuePaise),
        stockStatus: classifyStockStatus(availableQty, minStock),
      };
    });

    const batchCountsRes = await pool.request().query<{
      NearExpiryCount: number;
      ExpiredBatchCount: number;
    }>(`
      SELECT
        SUM(CASE WHEN IsActive = 1 AND AvailableQuantity > 0 AND ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) AND ExpiryDate <= DATEADD(DAY, 90, CONVERT(DATE, SYSUTCDATETIME())) THEN 1 ELSE 0 END) AS NearExpiryCount,
        SUM(CASE WHEN IsActive = 1 AND AvailableQuantity > 0 AND ExpiryDate < CONVERT(DATE, SYSUTCDATETIME()) THEN 1 ELSE 0 END) AS ExpiredBatchCount
      FROM dbo.MedicineBatches;
    `);
    const bc = batchCountsRes.recordset[0];

    const summary = {
      activeMedicines: allRows.length,
      totalAvailableUnits: allRows.reduce((s, r) => s + r.availableQty, 0),
      totalPurchaseValuePaise: allRows.reduce((s, r) => s + r.purchaseValuePaise, 0),
      totalSellingValuePaise: allRows.reduce((s, r) => s + r.sellingValuePaise, 0),
      lowStockCount: allRows.filter((r) => r.stockStatus === "LOW_STOCK").length,
      outOfStockCount: allRows.filter((r) => r.stockStatus === "OUT_OF_STOCK").length,
      nearExpiryBatchCount: Number(bc?.NearExpiryCount ?? 0),
      expiredBatchCount: Number(bc?.ExpiredBatchCount ?? 0),
    };

    const items = stockStatus ? allRows.filter((r) => r.stockStatus === stockStatus) : allRows;
    return { summary, items };
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function listSuppliers(search = "", status = "") {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    const conditions: string[] = [];
    if (search.trim()) {
      req.input("search", sql.NVarChar(120), `%${search.trim().slice(0, 100)}%`);
      conditions.push("(s.SupplierName LIKE @search OR s.MobileNumber LIKE @search OR s.GSTIN LIKE @search)");
    }
    if (status === "active") conditions.push("s.IsActive = 1");
    else if (status === "inactive") conditions.push("s.IsActive = 0");

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await req.query<{
      SupplierId: string;
      SupplierName: string;
      ContactPerson: string | null;
      MobileNumber: string | null;
      Email: string | null;
      GSTIN: string | null;
      City: string | null;
      State: string | null;
      IsActive: boolean;
      PurchaseCount: number;
      TotalPurchasedPaise: number;
      CreatedAt: Date | string;
    }>(`
      SELECT
        CONVERT(NVARCHAR(32), s.SupplierId) AS SupplierId,
        s.SupplierName,
        s.ContactPerson,
        s.MobileNumber,
        s.Email,
        s.GSTIN,
        s.City,
        s.State,
        s.IsActive,
        (SELECT COUNT(1) FROM dbo.MedicinePurchases p WHERE p.SupplierId = s.SupplierId AND p.Status = 'RECEIVED') AS PurchaseCount,
        COALESCE((SELECT SUM(p.GrandTotalPaise) FROM dbo.MedicinePurchases p WHERE p.SupplierId = s.SupplierId AND p.Status = 'RECEIVED'), 0) AS TotalPurchasedPaise,
        s.CreatedAt
      FROM dbo.Suppliers s
      ${where}
      ORDER BY s.SupplierName ASC;
    `);
    return res.recordset.map((r) => ({
      id: String(r.SupplierId),
      supplierName: r.SupplierName,
      contactPerson: r.ContactPerson,
      mobileNumber: r.MobileNumber,
      email: r.Email,
      gstin: r.GSTIN,
      city: r.City,
      state: r.State,
      isActive: Boolean(r.IsActive),
      purchaseCount: Number(r.PurchaseCount),
      totalPurchasedPaise: Number(r.TotalPurchasedPaise),
      createdAt: toIso(r.CreatedAt),
    }));
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function createSupplier(rawInput: unknown) {
  const input = supplierSchema.parse(rawInput);
  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("name", sql.NVarChar(180), input.supplierName)
      .input("contact", sql.NVarChar(120), input.contactPerson)
      .input("mobile", sql.NVarChar(32), input.mobileNumber)
      .input("alt", sql.NVarChar(32), input.alternatePhone)
      .input("email", sql.NVarChar(254), input.email)
      .input("gstin", sql.NVarChar(20), input.gstin)
      .input("address", sql.NVarChar(500), input.address)
      .input("city", sql.NVarChar(100), input.city)
      .input("state", sql.NVarChar(100), input.state)
      .input("pincode", sql.NVarChar(20), input.pincode)
      .input("notes", sql.NVarChar(1000), input.notes)
      .query<{ Id: string }>(`
        INSERT INTO dbo.Suppliers (SupplierName, ContactPerson, MobileNumber, AlternatePhone, Email, GSTIN, Address, City, State, Pincode, Notes)
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.SupplierId) AS Id
        VALUES (@name, @contact, @mobile, @alt, @email, @gstin, @address, @city, @state, @pincode, @notes);
      `);
    return { id: String(res.recordset[0]!.Id), ...input, isActive: true };
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function updateSupplier(id: string, rawInput: unknown) {
  if (!isValidBigIntId(id)) throw new AppError("Invalid supplier ID.", "INVALID_ID", 400);
  const input = supplierSchema.parse(rawInput);
  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("id", sql.BigInt, id)
      .input("name", sql.NVarChar(180), input.supplierName)
      .input("contact", sql.NVarChar(120), input.contactPerson)
      .input("mobile", sql.NVarChar(32), input.mobileNumber)
      .input("alt", sql.NVarChar(32), input.alternatePhone)
      .input("email", sql.NVarChar(254), input.email)
      .input("gstin", sql.NVarChar(20), input.gstin)
      .input("address", sql.NVarChar(500), input.address)
      .input("city", sql.NVarChar(100), input.city)
      .input("state", sql.NVarChar(100), input.state)
      .input("pincode", sql.NVarChar(20), input.pincode)
      .input("notes", sql.NVarChar(1000), input.notes)
      .query(`
        UPDATE dbo.Suppliers
        SET SupplierName = @name, ContactPerson = @contact, MobileNumber = @mobile,
            AlternatePhone = @alt, Email = @email, GSTIN = @gstin,
            Address = @address, City = @city, State = @state, Pincode = @pincode,
            Notes = @notes, UpdatedAt = SYSUTCDATETIME()
        WHERE SupplierId = @id;
      `);
    if ((res.rowsAffected[0] ?? 0) === 0) throw new AppError("Supplier not found.", "NOT_FOUND", 404);
    return { id, ...input };
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function toggleSupplierStatus(id: string, isActive: boolean) {
  if (!isValidBigIntId(id)) throw new AppError("Invalid supplier ID.", "INVALID_ID", 400);
  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("id", sql.BigInt, id)
      .input("active", sql.Bit, isActive ? 1 : 0)
      .query("UPDATE dbo.Suppliers SET IsActive = @active, UpdatedAt = SYSUTCDATETIME() WHERE SupplierId = @id;");
    if ((res.rowsAffected[0] ?? 0) === 0) throw new AppError("Supplier not found.", "NOT_FOUND", 404);
    return { id, isActive };
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function listPurchases(status = "") {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    let where = "";
    if (status && (PURCHASE_STATUSES as readonly string[]).includes(status)) {
      req.input("status", sql.NVarChar(20), status);
      where = "WHERE p.Status = @status";
    }
    const res = await req.query<{
      PurchaseId: string;
      PurchaseNumber: string;
      SupplierId: string;
      SupplierName: string;
      SupplierInvoiceNumber: string | null;
      PurchaseDate: Date | string;
      Status: string;
      PaymentStatus: string;
      GrandTotalPaise: number;
      ItemCount: number;
      ConfirmedAt: Date | string | null;
    }>(`
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), p.PurchaseId) AS PurchaseId,
        p.PurchaseNumber,
        CONVERT(NVARCHAR(32), p.SupplierId) AS SupplierId,
        s.SupplierName,
        p.SupplierInvoiceNumber,
        p.PurchaseDate,
        p.Status,
        p.PaymentStatus,
        p.GrandTotalPaise,
        (SELECT COUNT(1) FROM dbo.MedicinePurchaseItems i WHERE i.PurchaseId = p.PurchaseId) AS ItemCount,
        p.ConfirmedAt
      FROM dbo.MedicinePurchases p
      INNER JOIN dbo.Suppliers s ON s.SupplierId = p.SupplierId
      ${where}
      ORDER BY p.PurchaseDate DESC, p.PurchaseId DESC;
    `);
    return res.recordset.map((r) => ({
      id: String(r.PurchaseId),
      purchaseNumber: r.PurchaseNumber,
      supplierId: String(r.SupplierId),
      supplierName: r.SupplierName,
      supplierInvoiceNumber: r.SupplierInvoiceNumber,
      purchaseDate: toDateOnly(r.PurchaseDate),
      status: r.Status,
      paymentStatus: r.PaymentStatus,
      grandTotalPaise: Number(r.GrandTotalPaise),
      itemCount: Number(r.ItemCount),
      confirmedAt: r.ConfirmedAt ? toIso(r.ConfirmedAt) : null,
    }));
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function createPurchaseDraft(rawInput: unknown, actorUserId?: string) {
  const input = savePurchaseSchema.parse(rawInput);
  const calc = computePurchaseTotals(input.items, input.discountPaise, input.otherChargesPaise);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
        "SELECT NEXT VALUE FOR dbo.PurchaseNumberSeq AS SeqVal;",
      );
      const purchaseNumber = `PUR-${new Date().getUTCFullYear()}-${String(Number(seqRes.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

      const ins = await new sql.Request(transaction)
        .input("num", sql.NVarChar(32), purchaseNumber)
        .input("supplierId", sql.BigInt, input.supplierId)
        .input("invNum", sql.NVarChar(80), input.supplierInvoiceNumber)
        .input("pDate", sql.Date, input.purchaseDate)
        .input("iDate", sql.Date, input.invoiceDate)
        .input("payStatus", sql.NVarChar(20), input.paymentStatus)
        .input("subtotal", sql.BigInt, calc.subtotalPaise)
        .input("discount", sql.BigInt, calc.discountPaise)
        .input("tax", sql.BigInt, calc.taxPaise)
        .input("other", sql.BigInt, calc.otherChargesPaise)
        .input("total", sql.BigInt, calc.grandTotalPaise)
        .input("notes", sql.NVarChar(1000), input.notes)
        .input("userId", sql.BigInt, userIdVal)
        .query<{ Id: string }>(`
          INSERT INTO dbo.MedicinePurchases (
            PurchaseNumber, SupplierId, SupplierInvoiceNumber, PurchaseDate, InvoiceDate,
            PaymentStatus, Status, SubtotalPaise, DiscountPaise, TaxPaise, OtherChargesPaise,
            GrandTotalPaise, Notes, CreatedByUserId
          )
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.PurchaseId) AS Id
          VALUES (
            @num, @supplierId, @invNum, @pDate, @iDate,
            @payStatus, 'DRAFT', @subtotal, @discount, @tax, @other,
            @total, @notes, @userId
          );
        `);

      const purchaseId = String(ins.recordset[0]!.Id);
      for (let i = 0; i < input.items.length; i += 1) {
        const item = input.items[i]!;
        const line = calc.lines[i]!;
        await new sql.Request(transaction)
          .input("purchaseId", sql.BigInt, purchaseId)
          .input("medId", sql.BigInt, item.medicineId)
          .input("batch", sql.NVarChar(80), item.batchNumber)
          .input("mfg", sql.Date, item.manufacturingDate)
          .input("exp", sql.Date, item.expiryDate)
          .input("pQty", sql.Int, item.purchasedQuantity)
          .input("fQty", sql.Int, item.freeQuantity)
          .input("rQty", sql.Int, line.receivedQuantity)
          .input("rate", sql.BigInt, item.purchaseRatePaise)
          .input("sell", sql.BigInt, item.sellingPricePaise)
          .input("mrp", sql.BigInt, item.mrpPaise ?? null)
          .input("disc", sql.BigInt, item.discountPaise)
          .input("taxRate", sql.Decimal(5, 2), item.taxRate)
          .input("taxAmt", sql.BigInt, line.taxAmountPaise)
          .input("lineTotal", sql.BigInt, line.lineTotalPaise)
          .query(`
            INSERT INTO dbo.MedicinePurchaseItems (
              PurchaseId, MedicineId, BatchNumber, ManufacturingDate, ExpiryDate,
              PurchasedQuantity, FreeQuantity, ReceivedQuantity, PurchaseRatePaise,
              SellingPricePaise, MrpPaise, DiscountPaise, TaxRate, TaxAmountPaise, LineTotalPaise
            )
            VALUES (
              @purchaseId, @medId, @batch, @mfg, @exp,
              @pQty, @fQty, @rQty, @rate,
              @sell, @mrp, @disc, @taxRate, @taxAmt, @lineTotal
            );
          `);
      }

      await transaction.commit();
      return { id: purchaseId, purchaseNumber, grandTotalPaise: calc.grandTotalPaise, status: "DRAFT" };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function confirmPurchase(purchaseId: string, actorUserId?: string) {
  if (!isValidBigIntId(purchaseId)) throw new AppError("Invalid purchase ID.", "INVALID_ID", 400);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const pRes = await new sql.Request(transaction)
        .input("id", sql.BigInt, purchaseId)
        .query<{ Status: string; SupplierId: string; PurchaseNumber: string }>(`
          SELECT Status, CONVERT(NVARCHAR(32), SupplierId) AS SupplierId, PurchaseNumber
          FROM dbo.MedicinePurchases WITH (UPDLOCK, HOLDLOCK)
          WHERE PurchaseId = @id;
        `);

      const purchase = pRes.recordset[0];
      if (!purchase) throw new AppError("Purchase not found.", "NOT_FOUND", 404);
      if (purchase.Status !== "DRAFT") {
        throw new AppError("Only draft purchases can be confirmed. Stock was already added or purchase cancelled.", "ALREADY_CONFIRMED", 409);
      }

      const itemsRes = await new sql.Request(transaction)
        .input("id", sql.BigInt, purchaseId)
        .query<{
          PurchaseItemId: string;
          MedicineId: string;
          BatchNumber: string;
          ManufacturingDate: Date | string | null;
          ExpiryDate: Date | string;
          ReceivedQuantity: number;
          PurchaseRatePaise: number;
          SellingPricePaise: number;
          MrpPaise: number | null;
        }>(`
          SELECT
            CONVERT(NVARCHAR(32), PurchaseItemId) AS PurchaseItemId,
            CONVERT(NVARCHAR(32), MedicineId) AS MedicineId,
            BatchNumber, ManufacturingDate, ExpiryDate, ReceivedQuantity,
            PurchaseRatePaise, SellingPricePaise, MrpPaise
          FROM dbo.MedicinePurchaseItems
          WHERE PurchaseId = @id;
        `);

      if (itemsRes.recordset.length === 0) {
        throw new AppError("Cannot confirm a purchase with no line items.", "EMPTY_PURCHASE", 400);
      }

      for (const item of itemsRes.recordset) {
        const bRes = await new sql.Request(transaction)
          .input("medId", sql.BigInt, item.MedicineId)
          .input("supId", sql.BigInt, purchase.SupplierId)
          .input("purchId", sql.BigInt, purchaseId)
          .input("itemId", sql.BigInt, item.PurchaseItemId)
          .input("batch", sql.NVarChar(80), item.BatchNumber)
          .input("mfg", sql.Date, item.ManufacturingDate ? toDateOnly(item.ManufacturingDate) : null)
          .input("exp", sql.Date, toDateOnly(item.ExpiryDate))
          .input("qty", sql.Int, item.ReceivedQuantity)
          .input("rate", sql.BigInt, item.PurchaseRatePaise)
          .input("sell", sql.BigInt, item.SellingPricePaise)
          .input("mrp", sql.BigInt, item.MrpPaise)
          .query<{ BatchId: string }>(`
            INSERT INTO dbo.MedicineBatches (
              MedicineId, SupplierId, PurchaseId, PurchaseItemId, BatchNumber,
              ManufacturingDate, ExpiryDate, ReceivedQuantity, AvailableQuantity,
              PurchaseRatePaise, SellingPricePaise, MrpPaise
            )
            OUTPUT CONVERT(NVARCHAR(32), INSERTED.BatchId) AS BatchId
            VALUES (
              @medId, @supId, @purchId, @itemId, @batch,
              @mfg, @exp, @qty, @qty,
              @rate, @sell, @mrp
            );
          `);

        const batchId = String(bRes.recordset[0]!.BatchId);
        await new sql.Request(transaction)
          .input("medId", sql.BigInt, item.MedicineId)
          .input("batchId", sql.BigInt, batchId)
          .input("qty", sql.Int, item.ReceivedQuantity)
          .input("refId", sql.NVarChar(64), purchase.PurchaseNumber)
          .input("userId", sql.BigInt, userIdVal)
          .query(`
            INSERT INTO dbo.InventoryStockMovements (
              MedicineId, BatchId, MovementType, QuantityIn, QuantityOut,
              BalanceAfter, ReferenceType, ReferenceId, Reason, CreatedByUserId
            )
            VALUES (
              @medId, @batchId, 'PURCHASE_RECEIVED', @qty, 0,
              @qty, 'PURCHASE', @refId, N'Stock received from confirmed purchase', @userId
            );
          `);
      }

      await new sql.Request(transaction)
        .input("id", sql.BigInt, purchaseId)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          UPDATE dbo.MedicinePurchases
          SET Status = 'RECEIVED', ConfirmedByUserId = @userId, ConfirmedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
          WHERE PurchaseId = @id;
        `);

      await transaction.commit();
      return { id: purchaseId, purchaseNumber: purchase.PurchaseNumber, status: "RECEIVED" };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function listBatches(search = "", expiryFilter = "") {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    let where = "WHERE b.IsActive = 1";
    if (search.trim()) {
      req.input("search", sql.NVarChar(120), `%${search.trim().slice(0, 100)}%`);
      where += " AND (m.Name LIKE @search OR b.BatchNumber LIKE @search OR s.SupplierName LIKE @search)";
    }

    const res = await req.query<{
      BatchId: string;
      MedicineId: string;
      MedicineName: string;
      SupplierName: string;
      BatchNumber: string;
      ExpiryDate: Date | string;
      ReceivedQuantity: number;
      AvailableQuantity: number;
      PurchaseRatePaise: number;
      SellingPricePaise: number;
    }>(`
      SELECT TOP (250)
        CONVERT(NVARCHAR(32), b.BatchId) AS BatchId,
        CONVERT(NVARCHAR(32), b.MedicineId) AS MedicineId,
        m.Name AS MedicineName,
        s.SupplierName,
        b.BatchNumber,
        b.ExpiryDate,
        b.ReceivedQuantity,
        b.AvailableQuantity,
        b.PurchaseRatePaise,
        b.SellingPricePaise
      FROM dbo.MedicineBatches b
      INNER JOIN dbo.Medicines m ON m.MedicineId = b.MedicineId
      INNER JOIN dbo.Suppliers s ON s.SupplierId = b.SupplierId
      ${where}
      ORDER BY b.ExpiryDate ASC;
    `);

    const mapped = res.recordset.map((r) => {
      const expiryDate = toDateOnly(r.ExpiryDate);
      return {
        batchId: String(r.BatchId),
        medicineId: String(r.MedicineId),
        medicineName: r.MedicineName,
        supplierName: r.SupplierName,
        batchNumber: r.BatchNumber,
        expiryDate,
        expiryStatus: classifyExpiryBucket(expiryDate),
        receivedQuantity: Number(r.ReceivedQuantity),
        availableQuantity: Number(r.AvailableQuantity),
        purchaseRatePaise: Number(r.PurchaseRatePaise),
        sellingPricePaise: Number(r.SellingPricePaise),
      };
    });

    return expiryFilter ? mapped.filter((b) => b.expiryStatus === expiryFilter) : mapped;
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function listStockMovements(search = "") {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    let where = "";
    if (search.trim()) {
      req.input("search", sql.NVarChar(120), `%${search.trim().slice(0, 100)}%`);
      where = "WHERE (m.Name LIKE @search OR b.BatchNumber LIKE @search OR mv.ReferenceId LIKE @search)";
    }
    const res = await req.query<{
      MovementId: string;
      MedicineName: string;
      BatchNumber: string;
      MovementType: string;
      QuantityIn: number;
      QuantityOut: number;
      BalanceAfter: number;
      ReferenceId: string | null;
      Reason: string | null;
      UserName: string | null;
      CreatedAt: Date | string;
    }>(`
      SELECT TOP (250)
        CONVERT(NVARCHAR(32), mv.MovementId) AS MovementId,
        m.Name AS MedicineName,
        b.BatchNumber,
        mv.MovementType,
        mv.QuantityIn,
        mv.QuantityOut,
        mv.BalanceAfter,
        mv.ReferenceId,
        mv.Reason,
        u.Name AS UserName,
        mv.CreatedAt
      FROM dbo.InventoryStockMovements mv
      INNER JOIN dbo.Medicines m ON m.MedicineId = mv.MedicineId
      INNER JOIN dbo.MedicineBatches b ON b.BatchId = mv.BatchId
      LEFT JOIN dbo.Users u ON u.UserId = mv.CreatedByUserId
      ${where}
      ORDER BY mv.CreatedAt DESC, mv.MovementId DESC;
    `);
    return res.recordset.map((r) => ({
      id: String(r.MovementId),
      medicineName: r.MedicineName,
      batchNumber: r.BatchNumber,
      movementType: r.MovementType,
      quantityIn: Number(r.QuantityIn),
      quantityOut: Number(r.QuantityOut),
      balanceAfter: Number(r.BalanceAfter),
      referenceId: r.ReferenceId,
      reason: r.Reason,
      userName: r.UserName,
      createdAt: toIso(r.CreatedAt),
    }));
  } catch (error) {
    handleInventorySqlError(error);
  }
}

export async function recordStockAdjustment(rawInput: unknown, actorUserId?: string) {
  const input = stockAdjustmentSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  const isIncrease = input.adjustmentType === "STOCK_ADJUSTMENT_IN";

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const bRes = await new sql.Request(transaction)
        .input("batchId", sql.BigInt, input.batchId)
        .input("medId", sql.BigInt, input.medicineId)
        .query<{ AvailableQuantity: number }>(`
          SELECT AvailableQuantity
          FROM dbo.MedicineBatches WITH (UPDLOCK, HOLDLOCK)
          WHERE BatchId = @batchId AND MedicineId = @medId;
        `);

      const batch = bRes.recordset[0];
      if (!batch) throw new AppError("Batch not found for this medicine.", "NOT_FOUND", 404);

      const currentQty = Number(batch.AvailableQuantity);
      const nextQty = isIncrease ? currentQty + input.quantity : currentQty - input.quantity;
      if (nextQty < 0) {
        throw new AppError(
          `Insufficient stock. Available quantity is ${currentQty}.`,
          "INSUFFICIENT_STOCK",
          409,
        );
      }

      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
        "SELECT NEXT VALUE FOR dbo.AdjustmentNumberSeq AS SeqVal;",
      );
      const adjNumber = `ADJ-${new Date().getUTCFullYear()}-${String(Number(seqRes.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

      await new sql.Request(transaction)
        .input("num", sql.NVarChar(32), adjNumber)
        .input("medId", sql.BigInt, input.medicineId)
        .input("batchId", sql.BigInt, input.batchId)
        .input("type", sql.NVarChar(30), input.adjustmentType)
        .input("qty", sql.Int, input.quantity)
        .input("reason", sql.NVarChar(500), input.reason)
        .input("notes", sql.NVarChar(1000), input.notes)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          INSERT INTO dbo.StockAdjustments (
            AdjustmentNumber, MedicineId, BatchId, AdjustmentType, Quantity,
            Reason, Notes, Status, CreatedByUserId, ApprovedByUserId, ApprovedAt
          )
          VALUES (
            @num, @medId, @batchId, @type, @qty,
            @reason, @notes, 'APPROVED', @userId, @userId, SYSUTCDATETIME()
          );
        `);

      await new sql.Request(transaction)
        .input("batchId", sql.BigInt, input.batchId)
        .input("nextQty", sql.Int, nextQty)
        .query("UPDATE dbo.MedicineBatches SET AvailableQuantity = @nextQty, UpdatedAt = SYSUTCDATETIME() WHERE BatchId = @batchId;");

      await new sql.Request(transaction)
        .input("medId", sql.BigInt, input.medicineId)
        .input("batchId", sql.BigInt, input.batchId)
        .input("type", sql.NVarChar(30), input.adjustmentType)
        .input("qtyIn", sql.Int, isIncrease ? input.quantity : 0)
        .input("qtyOut", sql.Int, isIncrease ? 0 : input.quantity)
        .input("balance", sql.Int, nextQty)
        .input("refId", sql.NVarChar(64), adjNumber)
        .input("reason", sql.NVarChar(500), input.reason)
        .input("notes", sql.NVarChar(1000), input.notes)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          INSERT INTO dbo.InventoryStockMovements (
            MedicineId, BatchId, MovementType, QuantityIn, QuantityOut,
            BalanceAfter, ReferenceType, ReferenceId, Reason, Notes, CreatedByUserId
          )
          VALUES (
            @medId, @batchId, @type, @qtyIn, @qtyOut,
            @balance, 'ADJUSTMENT', @refId, @reason, @notes, @userId
          );
        `);

      await transaction.commit();
      return { adjustmentNumber: adjNumber, balanceAfter: nextQty };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleInventorySqlError(error);
  }
}
