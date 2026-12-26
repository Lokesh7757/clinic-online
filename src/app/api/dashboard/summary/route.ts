import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { getDashboardSummaryService } from "@/server/services/phase2-services";

export async function GET() {
  try {
    const actor = await requireUser();
    const summary = await getDashboardSummaryService(getPhase2Deps(), actor);
    return Response.json({ summary });
  } catch (error) {
    return errorResponse(error);
  }
}
