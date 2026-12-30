import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getPrescriptionDispensingDetail } from "@/modules/dispensing/sql-service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ prescriptionId: string }> },
) {
  try {
    await requirePermission("dispensing.view");
    const { prescriptionId } = await context.params;
    const data = await getPrescriptionDispensingDetail(prescriptionId);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
