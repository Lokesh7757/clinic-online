import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { createPurchaseDraft, listPurchases } from "@/modules/inventory/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("inventory.view");
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") ?? "";
    const purchases = await listPurchases(status);
    return NextResponse.json({ purchases });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("inventory.manage");
    const body = await request.json();
    const purchase = await createPurchaseDraft(body, user.id);
    return NextResponse.json({ purchase }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
