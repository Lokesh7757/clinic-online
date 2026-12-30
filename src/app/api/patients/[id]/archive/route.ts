import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { archivePatient } from "@/modules/patients/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requirePermission("patients.archive");
    const { id } = await context.params;
    const patient = await archivePatient(id, user.id);
    return Response.json({ patient });
  } catch (error) {
    return errorResponse(error);
  }
}
