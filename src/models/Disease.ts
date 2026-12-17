import { model, models, Schema } from "mongoose";

const DiseaseSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 160 },
  code: { type: String, trim: true, maxlength: 32 },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true, collection: "diseases" });

export default models.Disease || model("Disease", DiseaseSchema);
