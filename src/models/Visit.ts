import { model, models, Schema, Types } from "mongoose";

const VisitSchema = new Schema({
  patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
  visitDateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  tokenNumber: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  visitAt: { type: Date, default: Date.now, required: true },
  status: { type: String, enum: ["WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELLED"], default: "WAITING", index: true },
  reason: { type: String, maxlength: 4000 },
}, { timestamps: true, collection: "visits" });
VisitSchema.index({ visitDateKey: 1, tokenNumber: 1 }, { unique: true });
VisitSchema.index({ visitDateKey: 1, status: 1 });
VisitSchema.index({ patientId: 1, visitAt: -1 });

export default models.Visit || model("Visit", VisitSchema);
export type VisitId = Types.ObjectId;
