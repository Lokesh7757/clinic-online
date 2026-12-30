import { errorResponse } from "@/lib/errors";
import { requireSuperAdmin } from "@/modules/licensing/admin-auth";
import { listAdminAuditLogs } from "@/modules/licensing/service";

export async function GET() {
  try {
    await requireSuperAdmin();
    const logs = await listAdminAuditLogs();
    return Response.json({ logs });
  } catch (error) {
    return errorResponse(error);
  }
}
