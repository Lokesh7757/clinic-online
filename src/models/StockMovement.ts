import { model, models, Schema } from "mongoose";

const StockMovementSchema = new Schema({
  medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
  batchId: { type: Schema.Types.ObjectId, ref: "StockBatch" },
  type: { type: String, enum: ["OPENING", "PURCHASE", "DISPENSEMENT", "RETURN", "ADJUSTMENT"], required: true },
  quantity: { type: Number, required: true, min: 0.001 },
  reference: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, maxlength: 2000 },
}, { timestamps: true, collection: "stockmovements" });
StockMovementSchema.index({ medicineId: 1, createdAt: -1 });
StockMovementSchema.index({ batchId: 1, createdAt: -1 });

export default models.StockMovement || model("StockMovement", StockMovementSchema);
