import { model, models, Schema } from "mongoose";

const SymptomSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 160 },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true, collection: "symptoms" });

export default models.Symptom || model("Symptom", SymptomSchema);
