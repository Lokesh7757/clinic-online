import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { voidInvoiceWithReason } from "@/modules/billing/advanced-sql-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("billing.void");
    const { id } = await context.params;
    const body = await request.json();
    const result = await voidInvoiceWithReason(id, body, user.id);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
