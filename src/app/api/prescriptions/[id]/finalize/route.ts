import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { finalizePrescription } from "@/modules/prescriptions/sql-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("prescriptions.manage");
    const { id } = await context.params;
    const prescription = await finalizePrescription(id, user.id);
    return Response.json({ prescription });
  } catch (error) {
    return errorResponse(error);
  }
}
