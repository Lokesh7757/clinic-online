import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listDispensingHistory } from "@/modules/dispensing/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("dispensing.view");
    const { searchParams } = new URL(request.url);
    const history = await listDispensingHistory({
      search: searchParams.get("search") ?? "",
      patientId: searchParams.get("patientId") ?? "",
      date: searchParams.get("date") ?? "",
    });
    return NextResponse.json({ history });
  } catch (error) {
    return errorResponse(error);
  }
}
