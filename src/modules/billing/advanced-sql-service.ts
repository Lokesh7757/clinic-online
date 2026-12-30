import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { csvCell, toDateOnly, toIso } from "@/lib/format";
import { connectSQLServer } from "@/lib/sqlserver";
import { formatFullName, isValidBigIntId } from "@/modules/patients/schemas";
import {
  PAYMENT_METHODS,
  computeInvoiceTotals,
  voidInvoice,
} from "./sql-service";

export { csvCell };

export function computeAdvancedInvoiceTotals(
  items: Array<{ quantity: number; unitPricePaise: number }>,
  discountPaise = 0,
  taxPaise = 0,
  adjustmentPaise = 0,
) {
  return computeInvoiceTotals(items, discountPaise, taxPaise, adjustmentPaise);
}

export function computeCashClosingSummary(input: {
  openingCashPaise: number;
  cashCollectedPaise: number;
  cashRefundsPaise: number;
  cashExpensesPaise: number;
  actualCashPaise: number;
}) {
  const expectedCashPaise =
    input.openingCashPaise +
    input.cashCollectedPaise -
    input.cashRefundsPaise -
    input.cashExpensesPaise;
  const variancePaise = input.actualCashPaise - expectedCashPaise;
  return { expectedCashPaise, variancePaise };
}

export const refundSchema = z.object({
  amountPaise: z.coerce.number().int().min(1, "Refund amount must be greater than zero.").max(100_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: z
    .string()
    .max(120)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
  reason: z.string().trim().min(3, "Refund reason is required.").max(500),
});

export const voidWithReasonSchema = z.object({
  reason: z.string().trim().min(3, "A mandatory reason is required to void an invoice.").max(500),
});

export const cashExpenseSchema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format."),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(300),
  amountPaise: z.coerce.number().int().min(1).max(100_000_000),
});

export const cashClosingSchema = z.object({
  closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format."),
  openingCashPaise: z.coerce.number().int().min(0).max(1_000_000_000),
  actualCashPaise: z.coerce.number().int().min(0).max(1_000_000_000),
  varianceReason: z
    .string()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
  notes: z
    .string()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
});

// toDateOnly and toIso are imported from @/lib/format

function handleAdvancedSqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const err = error as { number?: number };
  if (err?.number === 208 || err?.number === 207) {
    throw new AppError(
      "Advanced billing schema not installed yet. Run database/migrations/010_advanced_billing_cash_closing.sql on ClinicManagement.",
      "ADVANCED_BILLING_SCHEMA_MISSING",
      503,
    );
  }
  if (err?.number === 2627 || err?.number === 2601) {
    throw new AppError("Duplicate record prevented (already closed or already exists).", "DUPLICATE_RECORD", 409);
  }
  throw error;
}

export async function recordRefund(invoiceId: string, rawInput: unknown, actorUserId?: string) {
  if (!isValidBigIntId(invoiceId)) throw new AppError("Invalid invoice ID.", "INVALID_ID", 400);
  const input = refundSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const invRes = await new sql.Request(transaction)
        .input("invId", sql.BigInt, invoiceId)
        .query<{ PatientId: string; PaidPaise: string | number; TotalPaise: string | number; VoidedAt: Date | string | null }>(`
          SELECT CONVERT(NVARCHAR(32), PatientId) AS PatientId, PaidPaise, TotalPaise, VoidedAt
          FROM dbo.Invoices WITH (UPDLOCK, HOLDLOCK)
          WHERE InvoiceId = @invId;
        `);
      const inv = invRes.recordset[0];
      if (!inv) throw new AppError("Invoice not found.", "NOT_FOUND", 404);

      const refSumRes = await new sql.Request(transaction)
        .input("invId", sql.BigInt, invoiceId)
        .query<{ RefundedPaise: string | number }>(`
          SELECT COALESCE(SUM(AmountPaise), 0) AS RefundedPaise
          FROM dbo.InvoiceRefunds WITH (UPDLOCK, HOLDLOCK)
          WHERE InvoiceId = @invId;
        `);

      const netRefundable = Number(inv.PaidPaise) - Number(refSumRes.recordset[0]?.RefundedPaise ?? 0);
      if (input.amountPaise > netRefundable) {
        throw new AppError(
          `Refund exceeds net refundable amount (${(netRefundable / 100).toFixed(2)} INR).`,
          "OVER_REFUND",
          409,
        );
      }

      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
        "SELECT NEXT VALUE FOR dbo.RefundNumberSeq AS SeqVal;",
      );
      const refundNumber = `RFND-${new Date().getUTCFullYear()}-${String(Number(seqRes.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

      const ins = await new sql.Request(transaction)
        .input("num", sql.NVarChar(32), refundNumber)
        .input("invId", sql.BigInt, invoiceId)
        .input("patId", sql.BigInt, inv.PatientId)
        .input("amt", sql.BigInt, input.amountPaise)
        .input("method", sql.NVarChar(30), input.method)
        .input("ref", sql.NVarChar(120), input.reference)
        .input("reason", sql.NVarChar(500), input.reason)
        .input("userId", sql.BigInt, userIdVal)
        .query<{ RefundId: string }>(`
          INSERT INTO dbo.InvoiceRefunds (RefundNumber, InvoiceId, PatientId, AmountPaise, Method, Reference, Reason, ProcessedByUserId)
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.RefundId) AS RefundId
          VALUES (@num, @invId, @patId, @amt, @method, @ref, @reason, @userId);
        `);

      await new sql.Request(transaction)
        .input("invId", sql.BigInt, invoiceId)
        .input("prevTotal", sql.BigInt, Number(inv.TotalPaise))
        .input("newTotal", sql.BigInt, Number(inv.TotalPaise))
        .input("reason", sql.NVarChar(500), `Refund ${refundNumber}: ${input.reason}`)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          INSERT INTO dbo.InvoiceAuditLogs (InvoiceId, Action, PreviousTotalPaise, NewTotalPaise, Reason, ActorUserId)
          VALUES (@invId, 'REFUND_ISSUED', @prevTotal, @newTotal, @reason, @userId);
        `);

      await transaction.commit();
      return {
        refundId: String(ins.recordset[0]!.RefundId),
        refundNumber,
        amountPaise: input.amountPaise,
        method: input.method,
      };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function voidInvoiceWithReason(invoiceId: string, rawInput: unknown, actorUserId?: string) {
  const input = voidWithReasonSchema.parse(rawInput);
  await voidInvoice(invoiceId, input.reason, actorUserId);
  return { invoiceId, status: "VOIDED", reason: input.reason };
}

export async function listInvoiceAuditLogs(invoiceId: string) {
  if (!isValidBigIntId(invoiceId)) throw new AppError("Invalid invoice ID.", "INVALID_ID", 400);
  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("invId", sql.BigInt, invoiceId)
      .query<{
        AuditId: string;
        Action: string;
        PreviousTotalPaise: string | number | null;
        NewTotalPaise: string | number | null;
        Reason: string | null;
        ActorName: string | null;
        CreatedAt: Date | string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), a.AuditId) AS AuditId,
          a.Action, a.PreviousTotalPaise, a.NewTotalPaise, a.Reason, u.Name AS ActorName, a.CreatedAt
        FROM dbo.InvoiceAuditLogs a
        LEFT JOIN dbo.Users u ON u.UserId = a.ActorUserId
        WHERE a.InvoiceId = @invId
        ORDER BY a.CreatedAt DESC, a.AuditId DESC;
      `);
    return res.recordset.map((r) => ({
      auditId: String(r.AuditId),
      action: r.Action,
      previousTotalPaise: r.PreviousTotalPaise !== null ? Number(r.PreviousTotalPaise) : null,
      newTotalPaise: r.NewTotalPaise !== null ? Number(r.NewTotalPaise) : null,
      reason: r.Reason,
      actorName: r.ActorName,
      createdAt: toIso(r.CreatedAt),
    }));
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function getPaymentReceipt(paymentId: string) {
  if (!isValidBigIntId(paymentId)) throw new AppError("Invalid payment ID.", "INVALID_ID", 400);
  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("payId", sql.BigInt, paymentId)
      .query<{
        PaymentId: string;
        ReceiptNumber: string | null;
        AmountPaise: string | number;
        Method: string;
        Reference: string | null;
        PaidAt: Date | string;
        ReceivedByName: string | null;
        InvoiceId: string;
        InvoiceNumber: string;
        InvoiceTotalPaise: string | number;
        InvoicePaidPaise: string | number;
        PatientNumber: string;
        FirstName: string;
        LastName: string | null;
        Phone: string | null;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), pay.PaymentId) AS PaymentId,
          pay.ReceiptNumber,
          pay.AmountPaise,
          pay.Method,
          pay.Reference,
          pay.PaidAt,
          u.Name AS ReceivedByName,
          CONVERT(NVARCHAR(32), i.InvoiceId) AS InvoiceId,
          i.InvoiceNumber,
          i.TotalPaise AS InvoiceTotalPaise,
          i.PaidPaise AS InvoicePaidPaise,
          p.PatientNumber,
          p.FirstName,
          p.LastName,
          p.Phone
        FROM dbo.Payments pay
        INNER JOIN dbo.Invoices i ON i.InvoiceId = pay.InvoiceId
        INNER JOIN dbo.Patients p ON p.PatientId = i.PatientId
        LEFT JOIN dbo.Users u ON u.UserId = pay.ReceivedByUserId
        WHERE pay.PaymentId = @payId;
      `);
    const r = res.recordset[0];
    if (!r) throw new AppError("Payment receipt not found.", "NOT_FOUND", 404);
    const total = Number(r.InvoiceTotalPaise);
    const paid = Number(r.InvoicePaidPaise);
    return {
      paymentId: String(r.PaymentId),
      receiptNumber: r.ReceiptNumber ?? `RCPT-${r.PaymentId}`,
      amountPaise: Number(r.AmountPaise),
      method: r.Method,
      reference: r.Reference,
      paidAt: toIso(r.PaidAt),
      receivedByName: r.ReceivedByName,
      invoiceId: String(r.InvoiceId),
      invoiceNumber: r.InvoiceNumber,
      invoiceTotalPaise: total,
      invoicePaidPaise: paid,
      balancePaise: Math.max(0, total - paid),
      patientNumber: r.PatientNumber,
      patientName: formatFullName(r.FirstName, r.LastName),
      phone: r.Phone,
    };
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function getDailyCashClosingPreview(dateIso: string) {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
    ? dateIso
    : new Date().toISOString().slice(0, 10);
  try {
    const pool = await connectSQLServer();
    const payRes = await pool
      .request()
      .input("dt", sql.Date, safeDate)
      .query<{ Method: string; TotalPaise: string | number }>(`
        SELECT pay.Method, COALESCE(SUM(pay.AmountPaise), 0) AS TotalPaise
        FROM dbo.Payments pay
        WHERE CONVERT(DATE, pay.PaidAt) = @dt
        GROUP BY pay.Method;
      `);
    const map = new Map(payRes.recordset.map((r) => [r.Method, Number(r.TotalPaise)]));

    const refRes = await pool
      .request()
      .input("dt", sql.Date, safeDate)
      .query<{ CashRefunds: string | number }>(`
        SELECT COALESCE(SUM(AmountPaise), 0) AS CashRefunds
        FROM dbo.InvoiceRefunds
        WHERE CONVERT(DATE, RefundedAt) = @dt AND Method = 'CASH';
      `);

    const expRes = await pool
      .request()
      .input("dt", sql.Date, safeDate)
      .query<{ TotalExp: string | number }>(`
        SELECT COALESCE(SUM(AmountPaise), 0) AS TotalExp
        FROM dbo.CashExpenses
        WHERE ExpenseDate = @dt;
      `);

    const closingRes = await pool
      .request()
      .input("dt", sql.Date, safeDate)
      .query<{
        ClosingId: string;
        OpeningCashPaise: string | number;
        ExpectedCashPaise: string | number;
        ActualCashPaise: string | number;
        VariancePaise: string | number;
        VarianceReason: string | null;
        Notes: string | null;
        ClosedByName: string | null;
        ClosedAt: Date | string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), c.ClosingId) AS ClosingId,
          c.OpeningCashPaise, c.ExpectedCashPaise, c.ActualCashPaise,
          c.VariancePaise, c.VarianceReason, c.Notes, u.Name AS ClosedByName, c.ClosedAt
        FROM dbo.DailyCashClosings c
        LEFT JOIN dbo.Users u ON u.UserId = c.ClosedByUserId
        WHERE c.ClosingDate = @dt;
      `);

    const closed = closingRes.recordset[0] ?? null;
    return {
      date: safeDate,
      cashCollectedPaise: map.get("CASH") ?? 0,
      upiCollectedPaise: map.get("UPI") ?? 0,
      cardCollectedPaise: map.get("CARD") ?? 0,
      bankCollectedPaise: map.get("BANK_TRANSFER") ?? 0,
      otherCollectedPaise: map.get("OTHER") ?? 0,
      cashRefundsPaise: Number(refRes.recordset[0]?.CashRefunds ?? 0),
      cashExpensesPaise: Number(expRes.recordset[0]?.TotalExp ?? 0),
      closingRecord: closed
        ? {
            closingId: String(closed.ClosingId),
            openingCashPaise: Number(closed.OpeningCashPaise),
            expectedCashPaise: Number(closed.ExpectedCashPaise),
            actualCashPaise: Number(closed.ActualCashPaise),
            variancePaise: Number(closed.VariancePaise),
            varianceReason: closed.VarianceReason,
            notes: closed.Notes,
            closedByName: closed.ClosedByName,
            closedAt: toIso(closed.ClosedAt),
          }
        : null,
    };
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function recordCashExpense(rawInput: unknown, actorUserId?: string) {
  const input = cashExpenseSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("dt", sql.Date, input.expenseDate)
      .input("cat", sql.NVarChar(80), input.category)
      .input("desc", sql.NVarChar(300), input.description)
      .input("amt", sql.BigInt, input.amountPaise)
      .input("userId", sql.BigInt, userIdVal)
      .query<{ ExpenseId: string }>(`
        INSERT INTO dbo.CashExpenses (ExpenseDate, Category, Description, AmountPaise, RecordedByUserId)
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.ExpenseId) AS ExpenseId
        VALUES (@dt, @cat, @desc, @amt, @userId);
      `);
    return { expenseId: String(res.recordset[0]!.ExpenseId), ...input };
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function submitDailyCashClosing(rawInput: unknown, actorUserId?: string) {
  const input = cashClosingSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  const preview = await getDailyCashClosingPreview(input.closingDate);
  if (preview.closingRecord) {
    throw new AppError(`Cash closing for ${input.closingDate} has already been submitted.`, "ALREADY_CLOSED", 409);
  }

  const calc = computeCashClosingSummary({
    openingCashPaise: input.openingCashPaise,
    cashCollectedPaise: preview.cashCollectedPaise,
    cashRefundsPaise: preview.cashRefundsPaise,
    cashExpensesPaise: preview.cashExpensesPaise,
    actualCashPaise: input.actualCashPaise,
  });

  if (calc.variancePaise !== 0 && !input.varianceReason) {
    throw new AppError(
      "Explain the cash shortage or excess before closing the day.",
      "VARIANCE_REASON_REQUIRED",
      400,
    );
  }

  try {
    const pool = await connectSQLServer();
    const res = await pool
      .request()
      .input("dt", sql.Date, input.closingDate)
      .input("opening", sql.BigInt, input.openingCashPaise)
      .input("cash", sql.BigInt, preview.cashCollectedPaise)
      .input("upi", sql.BigInt, preview.upiCollectedPaise)
      .input("card", sql.BigInt, preview.cardCollectedPaise)
      .input("bank", sql.BigInt, preview.bankCollectedPaise)
      .input("other", sql.BigInt, preview.otherCollectedPaise)
      .input("refunds", sql.BigInt, preview.cashRefundsPaise)
      .input("expenses", sql.BigInt, preview.cashExpensesPaise)
      .input("expected", sql.BigInt, calc.expectedCashPaise)
      .input("actual", sql.BigInt, input.actualCashPaise)
      .input("variance", sql.BigInt, calc.variancePaise)
      .input("vReason", sql.NVarChar(500), input.varianceReason)
      .input("notes", sql.NVarChar(1000), input.notes)
      .input("userId", sql.BigInt, userIdVal)
      .query<{ ClosingId: string }>(`
        INSERT INTO dbo.DailyCashClosings (
          ClosingDate, OpeningCashPaise, CashCollectedPaise, UpiCollectedPaise,
          CardCollectedPaise, BankCollectedPaise, OtherCollectedPaise,
          CashRefundsPaise, CashExpensesPaise, ExpectedCashPaise,
          ActualCashPaise, VariancePaise, VarianceReason, Notes, ClosedByUserId
        )
        OUTPUT CONVERT(NVARCHAR(32), INSERTED.ClosingId) AS ClosingId
        VALUES (
          @dt, @opening, @cash, @upi,
          @card, @bank, @other,
          @refunds, @expenses, @expected,
          @actual, @variance, @vReason, @notes, @userId
        );
      `);
    return {
      closingId: String(res.recordset[0]!.ClosingId),
      date: input.closingDate,
      ...calc,
    };
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function getPatientOutstandingLedger(search = "") {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    let where = "";
    if (search.trim()) {
      req.input("search", sql.NVarChar(120), `%${search.trim().slice(0, 100)}%`);
      where = "WHERE (p.PatientNumber LIKE @search OR p.FirstName LIKE @search OR p.LastName LIKE @search OR p.Phone LIKE @search)";
    }
    const res = await req.query<{
      PatientId: string;
      PatientNumber: string;
      FirstName: string;
      LastName: string | null;
      Phone: string | null;
      TotalBilledPaise: string | number;
      TotalPaidPaise: string | number;
      TotalRefundedPaise: string | number;
    }>(`
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.Phone,
        COALESCE((SELECT SUM(i.TotalPaise) FROM dbo.Invoices i WHERE i.PatientId = p.PatientId AND i.VoidedAt IS NULL), 0) AS TotalBilledPaise,
        COALESCE((SELECT SUM(i.PaidPaise) FROM dbo.Invoices i WHERE i.PatientId = p.PatientId AND i.VoidedAt IS NULL), 0) AS TotalPaidPaise,
        COALESCE((SELECT SUM(r.AmountPaise) FROM dbo.InvoiceRefunds r WHERE r.PatientId = p.PatientId), 0) AS TotalRefundedPaise
      FROM dbo.Patients p
      ${where}
      ORDER BY (
        COALESCE((SELECT SUM(i.TotalPaise) FROM dbo.Invoices i WHERE i.PatientId = p.PatientId AND i.VoidedAt IS NULL), 0) -
        COALESCE((SELECT SUM(i.PaidPaise) FROM dbo.Invoices i WHERE i.PatientId = p.PatientId AND i.VoidedAt IS NULL), 0)
      ) DESC, p.FirstName ASC;
    `);
    return res.recordset
      .map((r) => {
        const billed = Number(r.TotalBilledPaise);
        const paid = Number(r.TotalPaidPaise);
        const refunded = Number(r.TotalRefundedPaise);
        return {
          patientId: String(r.PatientId),
          patientNumber: r.PatientNumber,
          patientName: formatFullName(r.FirstName, r.LastName),
          phone: r.Phone,
          totalBilledPaise: billed,
          totalPaidPaise: paid,
          totalRefundedPaise: refunded,
          pendingBalancePaise: Math.max(0, billed - paid),
        };
      })
      .filter((r) => r.totalBilledPaise > 0 || r.totalRefundedPaise > 0);
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}

export async function getFinancialReport(type: string, dateFrom: string, dateTo: string) {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(dateFrom) ? dateFrom : new Date().toISOString().slice(0, 10);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(dateTo) ? dateTo : from;

  try {
    const pool = await connectSQLServer();
    if (type === "methods") {
      const res = await pool
        .request()
        .input("from", sql.Date, from)
        .input("to", sql.Date, to)
        .query<{ Method: string; TxCount: number; TotalPaise: string | number }>(`
          SELECT Method, COUNT(1) AS TxCount, COALESCE(SUM(AmountPaise), 0) AS TotalPaise
          FROM dbo.Payments
          WHERE CONVERT(DATE, PaidAt) BETWEEN @from AND @to
          GROUP BY Method
          ORDER BY TotalPaise DESC;
        `);
      return res.recordset.map((r) => ({
        method: r.Method,
        txCount: Number(r.TxCount),
        totalPaise: Number(r.TotalPaise),
      }));
    }

    if (type === "refunds") {
      const res = await pool
        .request()
        .input("from", sql.Date, from)
        .input("to", sql.Date, to)
        .query<{
          RefundNumber: string;
          InvoiceNumber: string;
          FirstName: string;
          LastName: string | null;
          AmountPaise: string | number;
          Method: string;
          Reason: string;
          RefundedAt: Date | string;
        }>(`
          SELECT r.RefundNumber, i.InvoiceNumber, p.FirstName, p.LastName, r.AmountPaise, r.Method, r.Reason, r.RefundedAt
          FROM dbo.InvoiceRefunds r
          INNER JOIN dbo.Invoices i ON i.InvoiceId = r.InvoiceId
          INNER JOIN dbo.Patients p ON p.PatientId = r.PatientId
          WHERE CONVERT(DATE, r.RefundedAt) BETWEEN @from AND @to
          ORDER BY r.RefundedAt DESC;
        `);
      return res.recordset.map((r) => ({
        refundNumber: r.RefundNumber,
        invoiceNumber: r.InvoiceNumber,
        patientName: formatFullName(r.FirstName, r.LastName),
        amountPaise: Number(r.AmountPaise),
        method: r.Method,
        reason: r.Reason,
        refundedAt: toIso(r.RefundedAt),
      }));
    }

    if (type === "dues") {
      return getPatientOutstandingLedger();
    }

    // Default: daily collections
    const res = await pool
      .request()
      .input("from", sql.Date, from)
      .input("to", sql.Date, to)
      .query<{ CollectionDate: Date | string; TxCount: number; TotalPaise: string | number }>(`
        SELECT CONVERT(DATE, PaidAt) AS CollectionDate, COUNT(1) AS TxCount, COALESCE(SUM(AmountPaise), 0) AS TotalPaise
        FROM dbo.Payments
        WHERE CONVERT(DATE, PaidAt) BETWEEN @from AND @to
        GROUP BY CONVERT(DATE, PaidAt)
        ORDER BY CollectionDate DESC;
      `);
    return res.recordset.map((r) => ({
      date: toDateOnly(r.CollectionDate),
      txCount: Number(r.TxCount),
      totalPaise: Number(r.TotalPaise),
    }));
  } catch (error) {
    handleAdvancedSqlError(error);
  }
}
