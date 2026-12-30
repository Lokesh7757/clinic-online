import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";

export async function GET() {
  try {
    const actor = await requireUser();
    const doctorId = actor.role === "DOCTOR" ? actor.id : undefined;
    const summary = await getIpdDeps().ipdRepo.getDashboardSummary(actor.clinicId, doctorId);
    return Response.json({ summary });
  } catch (error) {
    return errorResponse(error);
  }
}
