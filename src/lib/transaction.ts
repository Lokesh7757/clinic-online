import mongoose, { type ClientSession } from "mongoose";
import { connectMongoDB } from "@/lib/mongodb";

/** Requires MongoDB Atlas or another replica set with transaction support. */
export async function withMongoTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  await connectMongoDB();
  const session = await mongoose.startSession();
  let result: T | undefined;
  try {
    await session.withTransaction(async () => {
      result = await work(session);
    });
    if (result === undefined) throw new Error("Transaction completed without a result.");
    return result;
  } finally {
    await session.endSession();
  }
}
