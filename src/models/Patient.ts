import { model, models, Schema } from "mongoose";

const PatientSchema = new Schema({
  patientNumber: { type: String, required: true, unique: true, trim: true, maxlength: 32 },
  firstName: { type: String, required: true, trim: true, maxlength: 100 },
  lastName: { type: String, trim: true, maxlength: 100 },
  dateOfBirth: { type: Date, validate: { validator: (date: Date) => date <= new Date(), message: "Date of birth cannot be in the future." } },
  gender: { type: String, enum: ["FEMALE", "MALE", "OTHER", "UNKNOWN"], default: "UNKNOWN" },
  phone: { type: String, trim: true, maxlength: 32 },
  email: { type: String, lowercase: true, trim: true, maxlength: 254 },
  address: { type: String, trim: true, maxlength: 500 },
  allergies: { type: String, maxlength: 4000 },
  notes: { type: String, maxlength: 8000 },
  archivedAt: { type: Date, default: null },
}, { timestamps: true, collection: "patients" });
PatientSchema.index({ lastName: 1, firstName: 1 });
PatientSchema.index({ phone: 1 });
PatientSchema.index({ createdAt: -1 });

export default models.Patient || model("Patient", PatientSchema);
