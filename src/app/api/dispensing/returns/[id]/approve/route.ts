import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { approveMedicineReturn, approveReturnSchema } from "@/modules/dispensing/sql-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("dispensing.return_approve");
    const { id } = await context.params;
    const body = approveReturnSchema.parse(await request.json());
    const result = await approveMedicineReturn(id, body.approve, user.id);
    return NextResponse.json({ returnRecord: result });
  } catch (error) {
    return errorResponse(error);
  }
}
