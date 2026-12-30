import { errorResponse } from "@/lib/errors";
import { requireSuperAdmin } from "@/modules/licensing/admin-auth";
import { reactivateClinic } from "@/modules/licensing/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    const result = await reactivateClinic(id, admin.adminId);
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
