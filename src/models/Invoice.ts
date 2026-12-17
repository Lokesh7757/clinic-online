import { model, models, Schema } from "mongoose";

const InvoiceLineSchema = new Schema({
  description: { type: String, required: true, trim: true, maxlength: 240 },
  quantity: { type: Number, required: true, min: 0.001 },
  unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  lineTotalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  medicineId: { type: Schema.Types.ObjectId, ref: "Medicine" },
}, { _id: true });

const InvoiceSchema = new Schema({
  invoiceNumber: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
  patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
  visitId: { type: Schema.Types.ObjectId, ref: "Visit" },
  issuedAt: { type: Date, default: Date.now, required: true },
  subtotalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  discountPaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  taxPaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  totalPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  paidPaise: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  lines: { type: [InvoiceLineSchema], required: true, validate: [(lines: unknown[]) => lines.length > 0 && lines.length <= 100, "An invoice must have 1 to 100 lines."] },
  voidedAt: { type: Date, default: null },
}, { timestamps: true, collection: "invoices" });
InvoiceSchema.index({ patientId: 1, issuedAt: -1 });

export default models.Invoice || model("Invoice", InvoiceSchema);
