import { model, models, Schema } from "mongoose";

const AuditLogSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User" },
  action: { type: String, enum: ["CREATE", "UPDATE", "DELETE", "LOGIN", "LOGOUT", "DISPENSE", "PAYMENT"], required: true },
  entityType: { type: String, required: true, trim: true, maxlength: 80 },
  entityId: { type: Schema.Types.ObjectId },
  reference: { type: String, trim: true, maxlength: 120 },
  count: { type: Number, min: 0, validate: Number.isSafeInteger },
  amountPaise: { type: Number, min: 0, validate: Number.isSafeInteger },
  ipAddress: { type: String, maxlength: 64 },
}, { timestamps: { createdAt: true, updatedAt: false }, collection: "auditlogs" });
AuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });

export default models.AuditLog || model("AuditLog", AuditLogSchema);
