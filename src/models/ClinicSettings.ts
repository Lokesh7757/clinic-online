import { model, models, Schema } from "mongoose";

const ClinicSettingsSchema = new Schema({
  clinicKey: { type: String, default: "primary", unique: true, immutable: true },
  clinicName: { type: String, required: true, trim: true, maxlength: 160 },
  doctorName: { type: String, required: true, trim: true, maxlength: 120 },
  registrationNo: { type: String, trim: true, maxlength: 80 },
  address: { type: String, trim: true, maxlength: 500 },
  phone: { type: String, trim: true, maxlength: 32 },
  email: { type: String, lowercase: true, trim: true, maxlength: 254 },
  timezone: { type: String, default: "Asia/Kolkata", required: true },
  currency: { type: String, default: "INR", enum: ["INR"], required: true },
}, { timestamps: true, collection: "clinicsettings" });

export default models.ClinicSettings || model("ClinicSettings", ClinicSettingsSchema);
