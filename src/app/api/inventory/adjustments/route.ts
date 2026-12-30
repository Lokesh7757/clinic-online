import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { recordStockAdjustment } from "@/modules/inventory/sql-service";

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("inventory.adjust");
    const body = await request.json();
    const adjustment = await recordStockAdjustment(body, user.id);
    return NextResponse.json({ adjustment }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
