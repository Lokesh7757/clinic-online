import mongoose from "mongoose";
import { env } from "@/lib/env";

type MongoCache = { connection: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const globalForMongo = globalThis as typeof globalThis & { mongoCache?: MongoCache };
const cache = globalForMongo.mongoCache ?? { connection: null, promise: null };
globalForMongo.mongoCache = cache;
mongoose.set("autoIndex", env.NODE_ENV !== "production");

export async function connectMongoDB() {
  if (cache.connection) return cache.connection;
  if (!cache.promise) {
    if (!env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not configured. Legacy MongoDB scripts require MONGODB_URI.");
    }
    cache.promise = mongoose.connect(env.MONGODB_URI, {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
      appName: "clinic-management-system",
    });
  }
  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}
