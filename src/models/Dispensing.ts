import { model, models, Schema } from "mongoose";

const DispensingSchema = new Schema({
  prescriptionId: { type: Schema.Types.ObjectId, ref: "Prescription", required: true, index: true },
  prescriptionItemId: { type: Schema.Types.ObjectId, required: true },
  batchId: { type: Schema.Types.ObjectId, ref: "StockBatch", required: true, index: true },
  quantity: { type: Number, required: true, min: 0.001 },
  unitPricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  dispensedAt: { type: Date, default: Date.now, required: true },
}, { timestamps: true, collection: "dispensings" });
DispensingSchema.index({ prescriptionId: 1, dispensedAt: -1 });

export default models.Dispensing || model("Dispensing", DispensingSchema);
