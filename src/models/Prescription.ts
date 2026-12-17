import { model, models, Schema } from "mongoose";

const PrescriptionItemSchema = new Schema({
  medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
  medicineName: { type: String, required: true, trim: true, maxlength: 160 },
  strength: { type: String, trim: true, maxlength: 80 },
  form: { type: String, required: true, trim: true, maxlength: 80 },
  dosage: { type: String, required: true, trim: true, maxlength: 160 },
  frequency: { type: String, required: true, trim: true, maxlength: 160 },
  durationDays: { type: Number, min: 1, max: 3650, validate: Number.isInteger },
  quantity: { type: Number, required: true, min: 0.01, max: 100000 },
  instructions: { type: String, maxlength: 1000 },
}, { _id: true });

const PrescriptionSchema = new Schema({
  patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
  visitId: { type: Schema.Types.ObjectId, ref: "Visit", required: true, index: true },
  consultationId: { type: Schema.Types.ObjectId, ref: "Consultation", required: true, index: true },
  issuedAt: { type: Date, default: Date.now, required: true },
  instructions: { type: String, maxlength: 4000 },
  items: { type: [PrescriptionItemSchema], required: true, validate: [(items: unknown[]) => items.length > 0 && items.length <= 100, "A prescription must have 1 to 100 items."] },
}, { timestamps: true, collection: "prescriptions" });
PrescriptionSchema.index({ patientId: 1, issuedAt: -1 });

export default models.Prescription || model("Prescription", PrescriptionSchema);
