import { errorResponse } from "@/lib/errors";
import { requireSuperAdmin } from "@/modules/licensing/admin-auth";
import { getAdminDashboardStats } from "@/modules/licensing/service";

export async function GET() {
  try {
    await requireSuperAdmin();
    const stats = await getAdminDashboardStats();
    return Response.json(stats);
  } catch (error) {
    return errorResponse(error);
  }
}
