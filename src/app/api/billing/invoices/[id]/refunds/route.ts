import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { recordRefund } from "@/modules/billing/advanced-sql-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("billing.refund");
    const { id } = await context.params;
    const body = await request.json();
    const refund = await recordRefund(id, body, user.id);
    return NextResponse.json({ refund }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
