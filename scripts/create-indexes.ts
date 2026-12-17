import "dotenv/config";
import mongoose from "mongoose";
import { connectMongoDB } from "../src/lib/mongodb";
import AuditLog from "../src/models/AuditLog";
import ClinicSettings from "../src/models/ClinicSettings";
import Consultation from "../src/models/Consultation";
import Disease from "../src/models/Disease";
import Dispensing from "../src/models/Dispensing";
import Invoice from "../src/models/Invoice";
import Medicine from "../src/models/Medicine";
import MedicineForm from "../src/models/MedicineForm";
import Patient from "../src/models/Patient";
import Payment from "../src/models/Payment";
import Prescription from "../src/models/Prescription";
import StockBatch from "../src/models/StockBatch";
import StockMovement from "../src/models/StockMovement";
import Symptom from "../src/models/Symptom";
import TokenCounter from "../src/models/TokenCounter";
import Unit from "../src/models/Unit";
import User from "../src/models/User";
import Visit from "../src/models/Visit";
import Vitals from "../src/models/Vitals";

async function main() {
  await connectMongoDB();
  const models = [AuditLog, ClinicSettings, Consultation, Disease, Dispensing, Invoice, Medicine, MedicineForm, Patient, Payment, Prescription, StockBatch, StockMovement, Symptom, TokenCounter, Unit, User, Visit, Vitals];
  await Promise.all(models.map((model) => model.createIndexes()));
  console.log(`Ensured indexes for ${models.length} collections.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.name : "IndexSetupError");
  process.exitCode = 1;
}).finally(async () => mongoose.disconnect());
