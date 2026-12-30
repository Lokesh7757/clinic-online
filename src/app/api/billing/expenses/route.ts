import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { recordCashExpense } from "@/modules/billing/advanced-sql-service";

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("billing.cash_close");
    const body = await request.json();
    const expense = await recordCashExpense(body, user.id);
    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
