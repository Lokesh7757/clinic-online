import "dotenv/config";
import mongoose, { Types } from "mongoose";
import { withMongoTransaction } from "../src/lib/transaction";
import AuditLog from "../src/models/AuditLog";

async function main() {
  await AuditLog.createIndexes();
  await withMongoTransaction(async (session) => {
    const [probe] = await AuditLog.create([{
      action: "CREATE",
      entityType: "TransactionProbe",
      entityId: new Types.ObjectId(),
    }], { session });
    const result = await AuditLog.deleteOne({ _id: probe._id }, { session });
    if (result.deletedCount !== 1) throw new Error("Transaction probe could not be removed inside its transaction.");
  });
  console.log("MongoDB transaction support verified; no probe record was committed.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.name : "TransactionVerificationError");
  process.exitCode = 1;
}).finally(async () => mongoose.disconnect());
