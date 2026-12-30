import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getMasterCounts } from "@/modules/masters/sql-service";

export async function GET() {
  try {
    await requirePermission("masters.view");
    const counts = await getMasterCounts();
    return Response.json({ counts });
  } catch (error) {
    return errorResponse(error);
  }
}
