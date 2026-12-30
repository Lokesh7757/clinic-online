import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { formatInrFromPaise as sharedFormatInr, toDateOnly, toIso } from "@/lib/format";
import { connectSQLServer } from "@/lib/sqlserver";
import { formatFullName, isValidBigIntId } from "@/modules/patients/schemas";

export const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const INVOICE_STATUSES = ["UNPAID", "PARTIAL", "PAID", "VOIDED"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface InvoiceLineItemRecord {
  id: string;
  invoiceId: string;
  description: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface InvoicePaymentRecord {
  id: string;
  invoiceId: string;
  receiptNumber?: string | null;
  amountPaise: number;
  method: PaymentMethod;
  reference: string | null;
  notes?: string | null;
  receivedByName: string | null;
  paidAt: string;
}

export interface InvoiceSummaryRecord {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  visitId: string;
  visitTokenNumber: number;
  visitDateKey: string;
  totalPaise: number;
  paidPaise: number;
  balancePaise: number;
  status: InvoiceStatus;
  voidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
}

export interface InvoiceDetailRecord extends InvoiceSummaryRecord {
  items: InvoiceLineItemRecord[];
  payments: InvoicePaymentRecord[];
}

export interface BillingSummaryStats {
  totalInvoicedPaise: number;
  totalCollectedPaise: number;
  pendingBalancePaise: number;
  invoiceCount: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  voidedCount: number;
}

export interface BillableVisitOption {
  visitId: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  visitDateKey: string;
  tokenNumber: number;
  status: string;
  reason: string | null;
}

export function deriveInvoiceStatus(
  totalPaise: number,
  paidPaise: number,
  voidedAt: string | Date | null,
): InvoiceStatus {
  if (voidedAt) return "VOIDED";
  if (totalPaise === 0 || paidPaise >= totalPaise) return "PAID";
  if (paidPaise > 0) return "PARTIAL";
  return "UNPAID";
}

export function rupeesToPaise(amountRupees: number): number {
  if (!Number.isFinite(amountRupees) || amountRupees < 0) {
    throw new AppError("Amount must be a non-negative number.", "INVALID_AMOUNT", 400);
  }
  return Math.round(amountRupees * 100);
}

export function formatInrFromPaise(paise: number): string {
  return sharedFormatInr(paise, false);
}

/**
 * Single authoritative integer-paise invoice calculation.
 * Clamps discount to subtotal so invoices cannot go negative.
 */
export function computeInvoiceTotals(
  items: Array<{ quantity: number; unitPricePaise: number }>,
  discountPaise = 0,
  taxPaise = 0,
  adjustmentPaise = 0,
) {
  const subtotalPaise = items.reduce((sum, item) => sum + item.quantity * item.unitPricePaise, 0);
  const safeDiscount = Math.max(0, Math.min(discountPaise, subtotalPaise));
  const safeTax = Math.max(0, taxPaise);
  const totalPaise = Math.max(0, subtotalPaise - safeDiscount + safeTax + adjustmentPaise);
  return {
    subtotalPaise,
    discountPaise: safeDiscount,
    taxPaise: safeTax,
    adjustmentPaise,
    totalPaise,
  };
}

export const invoiceLineItemInputSchema = z.object({
  description: z.string().trim().min(1, "Enter a line item description.").max(250),
  quantity: z.coerce.number().int("Quantity must be a whole number.").min(1).max(10000),
  unitPricePaise: z.coerce.number().int("Unit price must be integer paise.").min(0).max(100_000_000),
});

const optionalTrim = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null));

export const createInvoiceSchema = z.object({
  patientId: z.string().refine(isValidBigIntId, "Select a valid patient."),
  visitId: z.string().refine(isValidBigIntId, "Select a valid OPD visit."),
  items: z.array(invoiceLineItemInputSchema).min(1, "Add at least one line item.").max(50),
  discountPaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
  taxPaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
  adjustmentPaise: z.coerce.number().int().min(-10_000_000).max(10_000_000).default(0),
  notes: optionalTrim(1000),
  initialPayment: z
    .object({
      amountPaise: z.coerce.number().int().min(1, "Payment amount must be greater than zero.").max(100_000_000),
      method: z.enum(PAYMENT_METHODS),
      reference: optionalTrim(120),
      idempotencyKey: optionalTrim(100),
      notes: optionalTrim(500),
    })
    .optional()
    .nullable(),
});

export const recordPaymentSchema = z.object({
  amountPaise: z.coerce.number().int().min(1, "Payment amount must be greater than zero.").max(100_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: optionalTrim(120),
  idempotencyKey: optionalTrim(100),
  notes: optionalTrim(500),
});

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(3, "A mandatory reason is required to void an invoice.").max(500),
});

export const listInvoicesQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .transform((v) => (v ? v.trim().slice(0, 100) : "")),
  status: z
    .union([z.enum(INVOICE_STATUSES), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  date: z
    .string()
    .optional()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined)),
});

function handleBillingSqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const err = error as { number?: number; message?: string };
  if (err?.number === 208 || (typeof err?.message === "string" && err.message.includes("Invalid object name"))) {
    throw new AppError(
      "Billing tables are not installed yet. Run database/migrations/004_clinical_inventory_billing.sql on ClinicManagement first.",
      "BILLING_SCHEMA_MISSING",
      503,
    );
  }
  throw error;
}

type InvoiceRow = {
  InvoiceId: string;
  InvoiceNumber: string;
  PatientId: string;
  PatientNumber: string;
  FirstName: string;
  LastName: string | null;
  Phone: string | null;
  VisitId: string;
  TokenNumber: number;
  VisitDateKey: Date | string;
  TotalPaise: string | number;
  PaidPaise: string | number;
  VoidedAt: Date | string | null;
  CreatedAt: Date | string;
  UpdatedAt: Date | string;
  ItemCount: number;
};

function mapInvoiceRow(row: InvoiceRow): InvoiceSummaryRecord {
  const totalPaise = Number(row.TotalPaise);
  const paidPaise = Number(row.PaidPaise);
  const voidedAt = row.VoidedAt ? toIso(row.VoidedAt) : null;
  return {
    id: String(row.InvoiceId),
    invoiceNumber: row.InvoiceNumber,
    patientId: String(row.PatientId),
    patientNumber: row.PatientNumber,
    patientName: formatFullName(row.FirstName, row.LastName),
    patientPhone: row.Phone,
    visitId: String(row.VisitId),
    visitTokenNumber: Number(row.TokenNumber),
    visitDateKey: toDateOnly(row.VisitDateKey),
    totalPaise,
    paidPaise,
    balancePaise: voidedAt ? 0 : Math.max(0, totalPaise - paidPaise),
    status: deriveInvoiceStatus(totalPaise, paidPaise, voidedAt),
    voidedAt,
    createdAt: toIso(row.CreatedAt),
    updatedAt: toIso(row.UpdatedAt),
    itemCount: Number(row.ItemCount ?? 0),
  };
}

export async function listInvoices(rawParams: unknown): Promise<{
  invoices: InvoiceSummaryRecord[];
  summary: BillingSummaryStats;
}> {
  const params = listInvoicesQuerySchema.parse(rawParams ?? {});

  try {
    const pool = await connectSQLServer();
    const request = pool.request();
    const conditions: string[] = [];

    if (params.search) {
      request.input("search", sql.NVarChar(120), `%${params.search}%`);
      conditions.push(`(
        i.InvoiceNumber LIKE @search
        OR p.PatientNumber LIKE @search
        OR p.FirstName LIKE @search
        OR p.LastName LIKE @search
        OR CONCAT(p.FirstName, N' ', COALESCE(p.LastName, N'')) LIKE @search
        OR p.Phone LIKE @search
      )`);
    }

    if (params.date) {
      request.input("visitDate", sql.Date, params.date);
      conditions.push("v.VisitDateKey = @visitDate");
    }

    if (params.status === "VOIDED") {
      conditions.push("i.VoidedAt IS NOT NULL");
    } else if (params.status === "PAID") {
      conditions.push("i.VoidedAt IS NULL AND (i.TotalPaise = 0 OR i.PaidPaise >= i.TotalPaise)");
    } else if (params.status === "PARTIAL") {
      conditions.push("i.VoidedAt IS NULL AND i.PaidPaise > 0 AND i.PaidPaise < i.TotalPaise");
    } else if (params.status === "UNPAID") {
      conditions.push("i.VoidedAt IS NULL AND i.TotalPaise > 0 AND i.PaidPaise = 0");
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const listResult = await request.query<InvoiceRow>(`
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), i.InvoiceId) AS InvoiceId,
        i.InvoiceNumber,
        CONVERT(NVARCHAR(32), i.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.Phone,
        CONVERT(NVARCHAR(32), i.VisitId) AS VisitId,
        v.TokenNumber,
        v.VisitDateKey,
        i.TotalPaise,
        i.PaidPaise,
        i.VoidedAt,
        i.CreatedAt,
        i.UpdatedAt,
        (SELECT COUNT(1) FROM dbo.InvoiceItems ii WHERE ii.InvoiceId = i.InvoiceId) AS ItemCount
      FROM dbo.Invoices i
      INNER JOIN dbo.Patients p ON p.PatientId = i.PatientId
      INNER JOIN dbo.Visits v ON v.VisitId = i.VisitId
      ${whereClause}
      ORDER BY i.CreatedAt DESC, i.InvoiceId DESC;
    `);

    const invoices = listResult.recordset.map(mapInvoiceRow);

    const summaryResult = await pool.request().query<{
      TotalInvoicedPaise: string | number | null;
      TotalCollectedPaise: string | number | null;
      InvoiceCount: number;
      PaidCount: number;
      PartialCount: number;
      UnpaidCount: number;
      VoidedCount: number;
    }>(`
      SELECT
        SUM(CASE WHEN VoidedAt IS NULL THEN TotalPaise ELSE 0 END) AS TotalInvoicedPaise,
        SUM(CASE WHEN VoidedAt IS NULL THEN PaidPaise ELSE 0 END) AS TotalCollectedPaise,
        COUNT(1) AS InvoiceCount,
        SUM(CASE WHEN VoidedAt IS NULL AND (TotalPaise = 0 OR PaidPaise >= TotalPaise) THEN 1 ELSE 0 END) AS PaidCount,
        SUM(CASE WHEN VoidedAt IS NULL AND PaidPaise > 0 AND PaidPaise < TotalPaise THEN 1 ELSE 0 END) AS PartialCount,
        SUM(CASE WHEN VoidedAt IS NULL AND TotalPaise > 0 AND PaidPaise = 0 THEN 1 ELSE 0 END) AS UnpaidCount,
        SUM(CASE WHEN VoidedAt IS NOT NULL THEN 1 ELSE 0 END) AS VoidedCount
      FROM dbo.Invoices;
    `);

    const agg = summaryResult.recordset[0];
    const totalInvoicedPaise = Number(agg?.TotalInvoicedPaise ?? 0);
    const totalCollectedPaise = Number(agg?.TotalCollectedPaise ?? 0);

    return {
      invoices,
      summary: {
        totalInvoicedPaise,
        totalCollectedPaise,
        pendingBalancePaise: Math.max(0, totalInvoicedPaise - totalCollectedPaise),
        invoiceCount: Number(agg?.InvoiceCount ?? 0),
        paidCount: Number(agg?.PaidCount ?? 0),
        partialCount: Number(agg?.PartialCount ?? 0),
        unpaidCount: Number(agg?.UnpaidCount ?? 0),
        voidedCount: Number(agg?.VoidedCount ?? 0),
      },
    };
  } catch (error) {
    handleBillingSqlError(error);
  }
}

export async function getInvoiceDetail(invoiceId: string): Promise<InvoiceDetailRecord> {
  if (!isValidBigIntId(invoiceId)) {
    throw new AppError("Invalid invoice identifier.", "INVALID_INVOICE_ID", 400);
  }

  try {
    const pool = await connectSQLServer();
    const headerRes = await pool
      .request()
      .input("invoiceId", sql.BigInt, invoiceId)
      .query<InvoiceRow>(`
        SELECT
          CONVERT(NVARCHAR(32), i.InvoiceId) AS InvoiceId,
          i.InvoiceNumber,
          CONVERT(NVARCHAR(32), i.PatientId) AS PatientId,
          p.PatientNumber,
          p.FirstName,
          p.LastName,
          p.Phone,
          CONVERT(NVARCHAR(32), i.VisitId) AS VisitId,
          v.TokenNumber,
          v.VisitDateKey,
          i.TotalPaise,
          i.PaidPaise,
          i.VoidedAt,
          i.CreatedAt,
          i.UpdatedAt,
          (SELECT COUNT(1) FROM dbo.InvoiceItems ii WHERE ii.InvoiceId = i.InvoiceId) AS ItemCount
        FROM dbo.Invoices i
        INNER JOIN dbo.Patients p ON p.PatientId = i.PatientId
        INNER JOIN dbo.Visits v ON v.VisitId = i.VisitId
        WHERE i.InvoiceId = @invoiceId;
      `);

    const row = headerRes.recordset[0];
    if (!row) {
      throw new AppError("Invoice not found.", "INVOICE_NOT_FOUND", 404);
    }

    const itemsRes = await pool
      .request()
      .input("invoiceId", sql.BigInt, invoiceId)
      .query<{
        InvoiceItemId: string;
        InvoiceId: string;
        DescriptionSnapshot: string;
        Quantity: number;
        UnitPricePaise: string | number;
        LineTotalPaise: string | number;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), InvoiceItemId) AS InvoiceItemId,
          CONVERT(NVARCHAR(32), InvoiceId) AS InvoiceId,
          DescriptionSnapshot,
          Quantity,
          UnitPricePaise,
          LineTotalPaise
        FROM dbo.InvoiceItems
        WHERE InvoiceId = @invoiceId
        ORDER BY InvoiceItemId ASC;
      `);

    const paymentsRes = await pool
      .request()
      .input("invoiceId", sql.BigInt, invoiceId)
      .query<{
        PaymentId: string;
        InvoiceId: string;
        AmountPaise: string | number;
        Method: PaymentMethod;
        Reference: string | null;
        ReceivedByName: string | null;
        PaidAt: Date | string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), pay.PaymentId) AS PaymentId,
          CONVERT(NVARCHAR(32), pay.InvoiceId) AS InvoiceId,
          pay.AmountPaise,
          pay.Method,
          pay.Reference,
          u.Name AS ReceivedByName,
          pay.PaidAt
        FROM dbo.Payments pay
        LEFT JOIN dbo.Users u ON u.UserId = pay.ReceivedByUserId
        WHERE pay.InvoiceId = @invoiceId
        ORDER BY pay.PaidAt DESC, pay.PaymentId DESC;
      `);

    const summary = mapInvoiceRow(row);
    return {
      ...summary,
      items: itemsRes.recordset.map((item) => ({
        id: String(item.InvoiceItemId),
        invoiceId: String(item.InvoiceId),
        description: item.DescriptionSnapshot,
        quantity: Number(item.Quantity),
        unitPricePaise: Number(item.UnitPricePaise),
        lineTotalPaise: Number(item.LineTotalPaise),
      })),
      payments: paymentsRes.recordset.map((pay) => ({
        id: String(pay.PaymentId),
        invoiceId: String(pay.InvoiceId),
        amountPaise: Number(pay.AmountPaise),
        method: pay.Method,
        reference: pay.Reference,
        receivedByName: pay.ReceivedByName,
        paidAt: toIso(pay.PaidAt),
      })),
    };
  } catch (error) {
    handleBillingSqlError(error);
  }
}

export async function createInvoice(
  rawInput: unknown,
  actorUserId?: string,
): Promise<InvoiceDetailRecord> {
  const input = createInvoiceSchema.parse(rawInput);

  const computedItems = input.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPricePaise: item.unitPricePaise,
    lineTotalPaise: item.quantity * item.unitPricePaise,
  }));

  const totals = computeInvoiceTotals(
    computedItems,
    input.discountPaise,
    input.taxPaise,
    input.adjustmentPaise,
  );
  const totalPaise = totals.totalPaise;
  if (input.initialPayment && input.initialPayment.amountPaise > totalPaise) {
    throw new AppError(
      "Initial payment cannot exceed the invoice total.",
      "OVERPAYMENT_NOT_ALLOWED",
      400,
    );
  }

  const paidPaise = input.initialPayment ? input.initialPayment.amountPaise : 0;
  const userIdValue = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    let newInvoiceId = "";
    try {
      const visitCheck = await new sql.Request(transaction)
        .input("visitId", sql.BigInt, input.visitId)
        .input("patientId", sql.BigInt, input.patientId)
        .query<{ VisitId: string }>(`
          SELECT CONVERT(NVARCHAR(32), v.VisitId) AS VisitId
          FROM dbo.Visits v
          INNER JOIN dbo.Patients p ON p.PatientId = v.PatientId
          WHERE v.VisitId = @visitId
            AND v.PatientId = @patientId;
        `);

      if (!visitCheck.recordset[0]) {
        throw new AppError(
          "Selected OPD visit was not found for this patient.",
          "VISIT_PATIENT_MISMATCH",
          404,
        );
      }

      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(`
        SELECT NEXT VALUE FOR dbo.InvoiceNumberSeq AS SeqVal;
      `);
      const seqNum = Number(seqRes.recordset[0]?.SeqVal ?? 1);
      const year = new Date().getUTCFullYear();
      const invoiceNumber = `INV-${year}-${String(seqNum).padStart(5, "0")}`;

      const insertRes = await new sql.Request(transaction)
        .input("invoiceNumber", sql.NVarChar(32), invoiceNumber)
        .input("patientId", sql.BigInt, input.patientId)
        .input("visitId", sql.BigInt, input.visitId)
        .input("subtotalPaise", sql.BigInt, totals.subtotalPaise)
        .input("discountPaise", sql.BigInt, totals.discountPaise)
        .input("taxPaise", sql.BigInt, totals.taxPaise)
        .input("adjustmentPaise", sql.BigInt, totals.adjustmentPaise)
        .input("totalPaise", sql.BigInt, totalPaise)
        .input("paidPaise", sql.BigInt, paidPaise)
        .input("notes", sql.NVarChar(1000), input.notes)
        .query<{ InvoiceId: string }>(`
          INSERT INTO dbo.Invoices (InvoiceNumber, PatientId, VisitId, SubtotalPaise, DiscountPaise, TaxPaise, AdjustmentPaise, TotalPaise, PaidPaise, Notes)
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.InvoiceId) AS InvoiceId
          VALUES (@invoiceNumber, @patientId, @visitId, @subtotalPaise, @discountPaise, @taxPaise, @adjustmentPaise, @totalPaise, @paidPaise, @notes);
        `);

      newInvoiceId = String(insertRes.recordset[0]!.InvoiceId);

      for (const item of computedItems) {
        await new sql.Request(transaction)
          .input("invoiceId", sql.BigInt, newInvoiceId)
          .input("description", sql.NVarChar(250), item.description)
          .input("quantity", sql.Int, item.quantity)
          .input("unitPricePaise", sql.BigInt, item.unitPricePaise)
          .input("lineTotalPaise", sql.BigInt, item.lineTotalPaise)
          .query(`
            INSERT INTO dbo.InvoiceItems (InvoiceId, DescriptionSnapshot, Quantity, UnitPricePaise, LineTotalPaise)
            VALUES (@invoiceId, @description, @quantity, @unitPricePaise, @lineTotalPaise);
          `);
      }

      await new sql.Request(transaction)
        .input("invId", sql.BigInt, newInvoiceId)
        .input("newTotal", sql.BigInt, totalPaise)
        .input("reason", sql.NVarChar(500), `Invoice ${invoiceNumber} created`)
        .input("userId", sql.BigInt, userIdValue)
        .query(`
          INSERT INTO dbo.InvoiceAuditLogs (InvoiceId, Action, PreviousTotalPaise, NewTotalPaise, Reason, ActorUserId)
          VALUES (@invId, 'INVOICE_CREATED', NULL, @newTotal, @reason, @userId);
        `);

      if (input.initialPayment) {
        const rcptSeq = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
          "SELECT NEXT VALUE FOR dbo.PaymentReceiptNumberSeq AS SeqVal;",
        );
        const receiptNumber = `RCPT-${year}-${String(Number(rcptSeq.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

        await new sql.Request(transaction)
          .input("invoiceId", sql.BigInt, newInvoiceId)
          .input("receiptNumber", sql.NVarChar(32), receiptNumber)
          .input("amountPaise", sql.BigInt, input.initialPayment.amountPaise)
          .input("method", sql.NVarChar(30), input.initialPayment.method)
          .input("reference", sql.NVarChar(120), input.initialPayment.reference)
          .input("idemKey", sql.NVarChar(100), input.initialPayment.idempotencyKey)
          .input("notes", sql.NVarChar(500), input.initialPayment.notes)
          .input("receivedByUserId", sql.BigInt, userIdValue)
          .query(`
            INSERT INTO dbo.Payments (InvoiceId, ReceiptNumber, AmountPaise, Method, Reference, IdempotencyKey, Notes, ReceivedByUserId)
            VALUES (@invoiceId, @receiptNumber, @amountPaise, @method, @reference, @idemKey, @notes, @receivedByUserId);
          `);

        await new sql.Request(transaction)
          .input("invId", sql.BigInt, newInvoiceId)
          .input("newTotal", sql.BigInt, totalPaise)
          .input("reason", sql.NVarChar(500), `Payment ${receiptNumber} (${input.initialPayment.method})`)
          .input("userId", sql.BigInt, userIdValue)
          .query(`
            INSERT INTO dbo.InvoiceAuditLogs (InvoiceId, Action, PreviousTotalPaise, NewTotalPaise, Reason, ActorUserId)
            VALUES (@invId, 'PAYMENT_RECORDED', @newTotal, @newTotal, @reason, @userId);
          `);
      }

      await transaction.commit();
    } catch (txError) {
      await transaction.rollback().catch(() => undefined);
      throw txError;
    }

    return getInvoiceDetail(newInvoiceId);
  } catch (error) {
    handleBillingSqlError(error);
  }
}

export async function recordInvoicePayment(
  invoiceId: string,
  rawInput: unknown,
  actorUserId?: string,
): Promise<InvoiceDetailRecord> {
  if (!isValidBigIntId(invoiceId)) {
    throw new AppError("Invalid invoice identifier.", "INVALID_INVOICE_ID", 400);
  }
  const input = recordPaymentSchema.parse(rawInput);
  const userIdValue = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      if (input.idempotencyKey) {
        const dupPay = await new sql.Request(transaction)
          .input("idemKey", sql.NVarChar(100), input.idempotencyKey)
          .query<{ PaymentId: string }>(`
            SELECT CONVERT(NVARCHAR(32), PaymentId) AS PaymentId
            FROM dbo.Payments WITH (UPDLOCK, HOLDLOCK)
            WHERE IdempotencyKey = @idemKey;
          `);
        if (dupPay.recordset[0]) {
          await transaction.commit();
          return getInvoiceDetail(invoiceId);
        }
      }

      const invRes = await new sql.Request(transaction)
        .input("invoiceId", sql.BigInt, invoiceId)
        .query<{
          TotalPaise: string | number;
          PaidPaise: string | number;
          VoidedAt: Date | string | null;
        }>(`
          SELECT TotalPaise, PaidPaise, VoidedAt
          FROM dbo.Invoices WITH (UPDLOCK, HOLDLOCK)
          WHERE InvoiceId = @invoiceId;
        `);

      const invoice = invRes.recordset[0];
      if (!invoice) {
        throw new AppError("Invoice not found.", "INVOICE_NOT_FOUND", 404);
      }
      if (invoice.VoidedAt) {
        throw new AppError("Cannot record payment on a voided invoice.", "INVOICE_VOIDED", 409);
      }

      const totalPaise = Number(invoice.TotalPaise);
      const paidPaise = Number(invoice.PaidPaise);
      const remainingPaise = totalPaise - paidPaise;

      if (remainingPaise <= 0) {
        throw new AppError("This invoice is already paid in full.", "INVOICE_ALREADY_PAID", 409);
      }
      if (input.amountPaise > remainingPaise) {
        throw new AppError(
          `Payment exceeds the pending balance of ${formatInrFromPaise(remainingPaise)}.`,
          "OVERPAYMENT_NOT_ALLOWED",
          400,
        );
      }

      const rcptSeq = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
        "SELECT NEXT VALUE FOR dbo.PaymentReceiptNumberSeq AS SeqVal;",
      );
      const receiptNumber = `RCPT-${new Date().getUTCFullYear()}-${String(Number(rcptSeq.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

      await new sql.Request(transaction)
        .input("invoiceId", sql.BigInt, invoiceId)
        .input("receiptNumber", sql.NVarChar(32), receiptNumber)
        .input("amountPaise", sql.BigInt, input.amountPaise)
        .input("method", sql.NVarChar(30), input.method)
        .input("reference", sql.NVarChar(120), input.reference)
        .input("idemKey", sql.NVarChar(100), input.idempotencyKey)
        .input("notes", sql.NVarChar(500), input.notes)
        .input("receivedByUserId", sql.BigInt, userIdValue)
        .query(`
          INSERT INTO dbo.Payments (InvoiceId, ReceiptNumber, AmountPaise, Method, Reference, IdempotencyKey, Notes, ReceivedByUserId)
          VALUES (@invoiceId, @receiptNumber, @amountPaise, @method, @reference, @idemKey, @notes, @receivedByUserId);
        `);

      await new sql.Request(transaction)
        .input("invoiceId", sql.BigInt, invoiceId)
        .input("newPaidPaise", sql.BigInt, paidPaise + input.amountPaise)
        .query(`
          UPDATE dbo.Invoices
          SET PaidPaise = @newPaidPaise, UpdatedAt = SYSUTCDATETIME()
          WHERE InvoiceId = @invoiceId;
        `);

      await new sql.Request(transaction)
        .input("invId", sql.BigInt, invoiceId)
        .input("total", sql.BigInt, totalPaise)
        .input("reason", sql.NVarChar(500), `Payment ${receiptNumber} (${input.method})`)
        .input("userId", sql.BigInt, userIdValue)
        .query(`
          INSERT INTO dbo.InvoiceAuditLogs (InvoiceId, Action, PreviousTotalPaise, NewTotalPaise, Reason, ActorUserId)
          VALUES (@invId, 'PAYMENT_RECORDED', @total, @total, @reason, @userId);
        `);

      await transaction.commit();
    } catch (txError) {
      await transaction.rollback().catch(() => undefined);
      throw txError;
    }

    return getInvoiceDetail(invoiceId);
  } catch (error) {
    handleBillingSqlError(error);
  }
}

export async function voidInvoice(
  invoiceId: string,
  rawReason?: string,
  actorUserId?: string,
): Promise<InvoiceDetailRecord> {
  if (!isValidBigIntId(invoiceId)) {
    throw new AppError("Invalid invoice identifier.", "INVALID_INVOICE_ID", 400);
  }
  const { reason } = voidInvoiceSchema.parse({ reason: rawReason ?? "" });
  const userIdValue = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const invRes = await new sql.Request(transaction)
        .input("invoiceId", sql.BigInt, invoiceId)
        .query<{ TotalPaise: string | number; VoidedAt: Date | string | null }>(`
          SELECT TotalPaise, VoidedAt
          FROM dbo.Invoices WITH (UPDLOCK, HOLDLOCK)
          WHERE InvoiceId = @invoiceId;
        `);
      const inv = invRes.recordset[0];
      if (!inv) {
        throw new AppError("Invoice not found.", "INVOICE_NOT_FOUND", 404);
      }
      if (inv.VoidedAt) {
        throw new AppError("Invoice is already voided.", "INVOICE_ALREADY_VOIDED", 409);
      }

      await new sql.Request(transaction)
        .input("invoiceId", sql.BigInt, invoiceId)
        .input("reason", sql.NVarChar(500), reason)
        .input("userId", sql.BigInt, userIdValue)
        .query(`
          UPDATE dbo.Invoices
          SET VoidedAt = SYSUTCDATETIME(), VoidReason = @reason, VoidedByUserId = @userId, UpdatedAt = SYSUTCDATETIME()
          WHERE InvoiceId = @invoiceId;
        `);

      await new sql.Request(transaction)
        .input("invId", sql.BigInt, invoiceId)
        .input("prevTotal", sql.BigInt, Number(inv.TotalPaise))
        .input("reason", sql.NVarChar(500), reason)
        .input("userId", sql.BigInt, userIdValue)
        .query(`
          INSERT INTO dbo.InvoiceAuditLogs (InvoiceId, Action, PreviousTotalPaise, NewTotalPaise, Reason, ActorUserId)
          VALUES (@invId, 'INVOICE_VOIDED', @prevTotal, 0, @reason, @userId);
        `);

      await transaction.commit();
    } catch (txError) {
      await transaction.rollback().catch(() => undefined);
      throw txError;
    }

    return getInvoiceDetail(invoiceId);
  } catch (error) {
    handleBillingSqlError(error);
  }
}

export async function listBillableVisits(search = ""): Promise<BillableVisitOption[]> {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    const trimmed = search.trim().slice(0, 100);
    let where = "";
    if (trimmed) {
      req.input("search", sql.NVarChar(120), `%${trimmed}%`);
      where = `WHERE (
        p.PatientNumber LIKE @search
        OR p.FirstName LIKE @search
        OR p.LastName LIKE @search
        OR CONCAT(p.FirstName, N' ', COALESCE(p.LastName, N'')) LIKE @search
        OR p.Phone LIKE @search
      )`;
    }

    const res = await req.query<{
      VisitId: string;
      PatientId: string;
      PatientNumber: string;
      FirstName: string;
      LastName: string | null;
      Phone: string | null;
      VisitDateKey: Date | string;
      TokenNumber: number;
      Status: string;
      Reason: string | null;
    }>(`
      SELECT TOP (50)
        CONVERT(NVARCHAR(32), v.VisitId) AS VisitId,
        CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.Phone,
        v.VisitDateKey,
        v.TokenNumber,
        v.Status,
        v.Reason
      FROM dbo.Visits v
      INNER JOIN dbo.Patients p ON p.PatientId = v.PatientId
      ${where}
      ORDER BY v.VisitDateKey DESC, v.TokenNumber DESC;
    `);

    return res.recordset.map((r) => ({
      visitId: String(r.VisitId),
      patientId: String(r.PatientId),
      patientNumber: r.PatientNumber,
      patientName: formatFullName(r.FirstName, r.LastName),
      patientPhone: r.Phone,
      visitDateKey: toDateOnly(r.VisitDateKey),
      tokenNumber: Number(r.TokenNumber),
      status: r.Status,
      reason: r.Reason,
    }));
  } catch (error) {
    handleBillingSqlError(error);
  }
}
