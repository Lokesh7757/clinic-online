import { errorResponse } from "@/lib/errors";
import { requireSuperAdmin } from "@/modules/licensing/admin-auth";
import { getClinicDetails } from "@/modules/licensing/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireSuperAdmin();
    const { id } = await context.params;
    const clinic = await getClinicDetails(id);
    return Response.json(clinic);
  } catch (error) {
    return errorResponse(error);
  }
}
