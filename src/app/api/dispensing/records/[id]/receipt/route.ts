import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getDispensingRecord } from "@/modules/dispensing/sql-service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("dispensing.view");
    const { id } = await context.params;
    const record = await getDispensingRecord(id);
    return NextResponse.json({
      receipt: record,
      clinic: {
        name: "Clinic Desk",
        footerNote: "Medicines once dispensed can only be returned unopened with original receipt and batch verification.",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
