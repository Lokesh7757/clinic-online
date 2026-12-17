import { model, models, Schema } from "mongoose";

const UnitSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  symbol: { type: String, required: true, unique: true, trim: true, maxlength: 16 },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true, collection: "units" });

export default models.Unit || model("Unit", UnitSchema);
