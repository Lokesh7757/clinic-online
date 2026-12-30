import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getAvailableBatches } from "@/modules/dispensing/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("dispensing.view");
    const { searchParams } = new URL(request.url);
    const medicineId = searchParams.get("medicineId") ?? undefined;
    const batches = await getAvailableBatches(medicineId);
    return NextResponse.json({ batches });
  } catch (error) {
    return errorResponse(error);
  }
}
