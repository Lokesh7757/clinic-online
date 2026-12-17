import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { withMongoTransaction } from "@/lib/transaction";
import AuditLog from "@/models/AuditLog";
import Invoice from "@/models/Invoice";
import Payment from "@/models/Payment";

const objectId = z.string().refine(Types.ObjectId.isValid);
const inputSchema = z.object({
  userId: objectId,
  invoiceId: objectId,
  amountPaise: z.number().int().positive().safe(),
  method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"]),
  reference: z.string().trim().max(120).optional(),
});

export async function recordPayment(raw: unknown) {
  const input = inputSchema.parse(raw);
  return withMongoTransaction(async (session) => {
    const invoice = await Invoice.findById(input.invoiceId).session(session);
    if (!invoice || invoice.voidedAt) throw new AppError("Invoice is unavailable.", "INVOICE_NOT_FOUND", 404);
    if (input.amountPaise > invoice.totalPaise - invoice.paidPaise) {
      throw new AppError("Payment exceeds the invoice balance.", "PAYMENT_EXCEEDS_BALANCE", 409);
    }
    const update = await Invoice.updateOne(
      { _id: invoice._id, paidPaise: invoice.paidPaise, voidedAt: null },
      { $inc: { paidPaise: input.amountPaise } },
      { session, runValidators: true },
    );
    if (update.modifiedCount !== 1) throw new AppError("Invoice balance changed. Retry the payment.", "PAYMENT_CONFLICT", 409);

    const [payment] = await Payment.create([{
      invoiceId: invoice._id,
      amountPaise: input.amountPaise,
      method: input.method,
      reference: input.reference,
    }], { session });
    await AuditLog.create([{
      userId: input.userId,
      action: "PAYMENT",
      entityType: "Invoice",
      entityId: invoice._id,
      reference: payment.id,
      amountPaise: input.amountPaise,
    }], { session });
    return payment;
  });
}
