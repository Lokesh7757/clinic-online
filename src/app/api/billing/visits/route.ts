import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listBillableVisits } from "@/modules/billing/sql-service";

export async function GET(request: Request) {
  try {
    await requirePermission("billing.view");
    const { searchParams } = new URL(request.url);
    const visits = await listBillableVisits(searchParams.get("search") ?? "");
    return Response.json({ visits });
  } catch (error) {
    return errorResponse(error);
  }
}
