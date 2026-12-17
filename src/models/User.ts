import { model, models, Schema } from "mongoose";

const UserSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  active: { type: Boolean, default: true, index: true },
  isPrimaryDoctor: { type: Boolean, default: false },
}, { timestamps: true, collection: "users" });
UserSchema.index({ isPrimaryDoctor: 1 }, { unique: true, partialFilterExpression: { isPrimaryDoctor: true } });

export default models.User || model("User", UserSchema);
