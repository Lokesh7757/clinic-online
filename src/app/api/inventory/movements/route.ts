import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";

export async function GET() {
  try {
    const actor = await requireUser();
    const movements = await getPhase2Deps().inventoryRepo.listMovements(actor.clinicId, 100);
    return Response.json({ movements });
  } catch (error) {
    return errorResponse(error);
  }
}
