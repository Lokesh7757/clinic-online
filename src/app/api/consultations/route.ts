import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listConsultationVisits } from "@/modules/consultation/sql-service";

export async function GET(request: Request) {
  try {
    await requirePermission("consultations.view");
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const date = searchParams.get("date") ?? "";
    const items = await listConsultationVisits(search, date);
    return Response.json({ items });
  } catch (error) {
    return errorResponse(error);
  }
}
