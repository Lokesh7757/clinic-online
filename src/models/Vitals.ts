import { model, models, Schema } from "mongoose";

const VitalsSchema = new Schema({
  consultationId: { type: Schema.Types.ObjectId, ref: "Consultation", required: true, unique: true },
  temperatureC: { type: Number, min: 25, max: 45 },
  systolicMmHg: { type: Number, min: 30, max: 300, validate: Number.isInteger },
  diastolicMmHg: { type: Number, min: 20, max: 200, validate: Number.isInteger },
  pulseBpm: { type: Number, min: 0, max: 300, validate: Number.isInteger },
  respiratoryRate: { type: Number, min: 0, max: 100, validate: Number.isInteger },
  oxygenSaturation: { type: Number, min: 0, max: 100, validate: Number.isInteger },
  heightCm: { type: Number, min: 20, max: 280 },
  weightKg: { type: Number, min: 0.2, max: 500 },
}, { timestamps: true, collection: "vitals" });

export default models.Vitals || model("Vitals", VitalsSchema);
