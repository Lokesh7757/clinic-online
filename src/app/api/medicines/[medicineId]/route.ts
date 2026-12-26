import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { updateMedicineService } from "@/server/services/phase2-services";

type RouteContext = { params: Promise<{ medicineId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { medicineId } = await context.params;
    const body = await request.json();
    const medicine = await updateMedicineService(getPhase2Deps(), actor, medicineId, body);
    return Response.json({ medicine });
  } catch (error) {
    return errorResponse(error);
  }
}
