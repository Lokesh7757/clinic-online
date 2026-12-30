import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getDispensingDashboardAndQueue } from "@/modules/dispensing/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("dispensing.view");
    const { searchParams } = new URL(request.url);
    const data = await getDispensingDashboardAndQueue({
      search: searchParams.get("search") ?? "",
      status: searchParams.get("status") ?? "",
      date: searchParams.get("date") ?? "",
    });
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
