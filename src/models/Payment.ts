import { model, models, Schema } from "mongoose";

const PaymentSchema = new Schema({
  invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: true, index: true },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  method: { type: String, enum: ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"], required: true },
  status: { type: String, enum: ["PENDING", "COMPLETED", "REFUNDED", "FAILED"], default: "COMPLETED" },
  reference: { type: String, trim: true, maxlength: 120 },
  paidAt: { type: Date, default: Date.now, required: true },
}, { timestamps: true, collection: "payments" });
PaymentSchema.index({ invoiceId: 1, paidAt: -1 });

export default models.Payment || model("Payment", PaymentSchema);
