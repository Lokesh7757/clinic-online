import { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";

const patchSchema = z.object({ isActive: z.boolean() });
type RouteContext = { params: Promise<{ symptomId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    if (actor.role !== "DOCTOR" && actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Not authorized.", "FORBIDDEN", 403);
    }
    const { symptomId } = await context.params;
    const body = patchSchema.parse(await request.json());
    const symptom = await getPhase2Deps().masterRepo.setSymptomActive(actor.clinicId, symptomId, body.isActive);
    if (!symptom) throw new AppError("Symptom not found.", "SYMPTOM_NOT_FOUND", 404);
    return Response.json({ symptom });
  } catch (error) {
    return errorResponse(error);
  }
}
