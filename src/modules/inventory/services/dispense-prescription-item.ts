import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { withMongoTransaction } from "@/lib/transaction";
import AuditLog from "@/models/AuditLog";
import Dispensing from "@/models/Dispensing";
import Prescription from "@/models/Prescription";
import StockBatch from "@/models/StockBatch";
import StockMovement from "@/models/StockMovement";

const objectId = z.string().refine(Types.ObjectId.isValid);
const inputSchema = z.object({
  userId: objectId,
  prescriptionId: objectId,
  prescriptionItemId: objectId,
  batchId: objectId,
  quantity: z.number().positive().max(100000),
});

export async function dispensePrescriptionItem(raw: unknown) {
  const input = inputSchema.parse(raw);
  return withMongoTransaction(async (session) => {
    const prescription = await Prescription.findById(input.prescriptionId).session(session);
    const item = prescription?.items.id(input.prescriptionItemId);
    if (!item) throw new AppError("Prescription item was not found.", "PRESCRIPTION_ITEM_NOT_FOUND", 404);
    const claim = await Prescription.updateOne(
      { _id: prescription._id, __v: prescription.__v },
      { $inc: { __v: 1 } },
      { session },
    );
    if (claim.modifiedCount !== 1) throw new AppError("Prescription changed. Retry dispensing.", "DISPENSING_CONFLICT", 409);
    const priorDispensings = await Dispensing.aggregate([
      { $match: { prescriptionId: prescription._id, prescriptionItemId: item._id } },
      { $group: { _id: null, quantity: { $sum: "$quantity" } } },
    ]).session(session);
    const alreadyDispensed = priorDispensings[0]?.quantity ?? 0;
    if (alreadyDispensed + input.quantity > item.quantity) throw new AppError("Dispensed quantity exceeds the remaining prescribed quantity.", "QUANTITY_EXCEEDED", 409);

    const batch = await StockBatch.findOneAndUpdate(
      { _id: input.batchId, medicineId: item.medicineId, active: true, quantity: { $gte: input.quantity } },
      { $inc: { quantity: -input.quantity } },
      { new: true, session, runValidators: true },
    );
    if (!batch) throw new AppError("The medicine batch is unavailable or has insufficient stock.", "INSUFFICIENT_STOCK", 409);

    const [dispensing] = await Dispensing.create([{
      prescriptionId: prescription._id,
      prescriptionItemId: item._id,
      batchId: batch._id,
      quantity: input.quantity,
      unitPricePaise: batch.sellingPricePaise,
    }], { session });
    await StockMovement.create([{
      medicineId: batch.medicineId,
      batchId: batch._id,
      type: "DISPENSEMENT",
      quantity: input.quantity,
      reference: dispensing.id,
    }], { session });
    await AuditLog.create([{
      userId: input.userId,
      action: "DISPENSE",
      entityType: "Dispensing",
      entityId: dispensing._id,
      reference: dispensing.id,
      count: 1,
    }], { session });
    return dispensing;
  });
}
