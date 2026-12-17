import { Types } from "mongoose";
import { z } from "zod";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { withMongoTransaction } from "@/lib/transaction";
import Patient from "@/models/Patient";
import TokenCounter from "@/models/TokenCounter";
import Visit from "@/models/Visit";

const inputSchema = z.object({ patientId: z.string().refine(Types.ObjectId.isValid) });

function clinicDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: env.CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export async function allocateVisitToken(raw: unknown) {
  const { patientId } = inputSchema.parse(raw);
  const now = new Date();
  const visitDateKey = clinicDateKey(now);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await withMongoTransaction(async (session) => {
        const patientExists = await Patient.exists({ _id: patientId, archivedAt: null }).session(session);
        if (!patientExists) throw new AppError("Patient was not found.", "PATIENT_NOT_FOUND", 404);
        const counter = await TokenCounter.findOneAndUpdate(
          { dateKey: visitDateKey },
          { $inc: { lastToken: 1 }, $setOnInsert: { dateKey: visitDateKey } },
          { new: true, upsert: true, session, setDefaultsOnInsert: true },
        );
        if (!counter) throw new Error("Token counter could not be allocated.");
        const [visit] = await Visit.create([{ patientId, visitDateKey, tokenNumber: counter.lastToken, visitAt: now }], { session });
        return visit;
      });
    } catch (error) {
      const duplicateKey = typeof error === "object" && error !== null && "code" in error && error.code === 11000;
      if (!duplicateKey || attempt === 2) throw error;
    }
  }
  throw new Error("Token allocation failed.");
}
