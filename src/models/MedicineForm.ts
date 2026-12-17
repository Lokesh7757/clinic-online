import { model, models, Schema } from "mongoose";

const MedicineFormSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true, collection: "medicineforms" });

export default models.MedicineForm || model("MedicineForm", MedicineFormSchema);
