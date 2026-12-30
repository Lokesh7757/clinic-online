import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getPrescriptionContextByVisit } from "@/modules/prescriptions/sql-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ visitId: string }> },
) {
  try {
    await requirePermission("prescriptions.view");
    const { visitId } = await context.params;
    const result = await getPrescriptionContextByVisit(visitId);
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
