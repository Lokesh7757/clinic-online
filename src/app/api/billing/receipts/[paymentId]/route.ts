import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getPaymentReceipt } from "@/modules/billing/advanced-sql-service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ paymentId: string }> },
) {
  try {
    await requirePermission("billing.view");
    const { paymentId } = await context.params;
    const receipt = await getPaymentReceipt(paymentId);
    return NextResponse.json({ receipt });
  } catch (error) {
    return errorResponse(error);
  }
}
