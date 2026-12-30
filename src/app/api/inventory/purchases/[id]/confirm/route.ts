import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { confirmPurchase } from "@/modules/inventory/sql-service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("inventory.manage");
    const { id } = await context.params;
    const result = await confirmPurchase(id, user.id);
    return NextResponse.json({ purchase: result });
  } catch (error) {
    return errorResponse(error);
  }
}
