import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getPatientStats } from "@/modules/patients/service";

export async function GET() {
  try {
    await requirePermission("patients.view");
    const stats = await getPatientStats();
    return Response.json(stats);
  } catch (error) {
    return errorResponse(error);
  }
}
