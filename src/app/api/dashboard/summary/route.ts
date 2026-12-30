import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getClinicDashboardSummary } from "@/modules/opd/sql-service";

export async function GET() {
  try {
    await requirePermission("dashboard.view");
    const summary = await getClinicDashboardSummary();
    return Response.json(summary);
  } catch (error) {
    return errorResponse(error);
  }
}
