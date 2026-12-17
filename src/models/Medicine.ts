import { model, models, Schema } from "mongoose";

const MedicineSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  genericName: { type: String, trim: true, maxlength: 160 },
  strength: { type: String, trim: true, maxlength: 80 },
  medicineFormId: { type: Schema.Types.ObjectId, ref: "MedicineForm", required: true },
  unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: true },
  reorderLevel: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true, collection: "medicines" });
MedicineSchema.index({ name: 1, strength: 1, medicineFormId: 1 }, { unique: true });
MedicineSchema.index({ genericName: 1 });

export default models.Medicine || model("Medicine", MedicineSchema);
