import { model, models, Schema } from "mongoose";

const TokenCounterSchema = new Schema({
  dateKey: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  lastToken: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
}, { timestamps: true, collection: "tokencounters" });

export default models.TokenCounter || model("TokenCounter", TokenCounterSchema);
