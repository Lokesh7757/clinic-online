import { model, models, Schema } from "mongoose";

const ConsultationSchema = new Schema({
  visitId: { type: Schema.Types.ObjectId, ref: "Visit", required: true, unique: true },
  patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true, index: true },
  chiefComplaint: { type: String, maxlength: 4000 },
  examination: { type: String, maxlength: 8000 },
  diagnosis: { type: String, maxlength: 8000 },
  notes: { type: String, maxlength: 8000 },
  diseaseIds: [{ type: Schema.Types.ObjectId, ref: "Disease" }],
  symptomIds: [{ type: Schema.Types.ObjectId, ref: "Symptom" }],
}, { timestamps: true, collection: "consultations" });
ConsultationSchema.index({ patientId: 1, createdAt: -1 });

export default models.Consultation || model("Consultation", ConsultationSchema);
