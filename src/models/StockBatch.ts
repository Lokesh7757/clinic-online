import { model, models, Schema } from "mongoose";

const StockBatchSchema = new Schema({
  medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
  batchNumber: { type: String, required: true, trim: true, maxlength: 80 },
  expiresAt: { type: Date },
  quantity: { type: Number, required: true, default: 0, min: 0 },
  purchasePricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  sellingPricePaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  active: { type: Boolean, default: true },
}, { timestamps: true, collection: "stockbatches" });
StockBatchSchema.index({ medicineId: 1, batchNumber: 1 }, { unique: true });
StockBatchSchema.index({ medicineId: 1, expiresAt: 1 });

export default models.StockBatch || model("StockBatch", StockBatchSchema);
