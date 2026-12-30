import { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";

const patchSchema = z.object({ isActive: z.boolean() });
type RouteContext = { params: Promise<{ diseaseId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    if (actor.role !== "DOCTOR" && actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Not authorized.", "FORBIDDEN", 403);
    }
    const { diseaseId } = await context.params;
    const body = patchSchema.parse(await request.json());
    const disease = await getPhase2Deps().masterRepo.setDiseaseActive(actor.clinicId, diseaseId, body.isActive);
    if (!disease) throw new AppError("Disease not found.", "DISEASE_NOT_FOUND", 404);
    return Response.json({ disease });
  } catch (error) {
    return errorResponse(error);
  }
}
