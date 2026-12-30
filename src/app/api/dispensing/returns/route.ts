import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { createMedicineReturn, listReturns } from "@/modules/dispensing/sql-service";

export async function GET() {
  try {
    await requirePermission("dispensing.view");
    const returns = await listReturns();
    return NextResponse.json({ returns });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("dispensing.return");
    const body = await request.json();
    const result = await createMedicineReturn(body, user.id);
    return NextResponse.json({ returnRecord: result }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
