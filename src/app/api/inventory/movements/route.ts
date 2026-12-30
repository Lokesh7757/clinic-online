import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listStockMovements } from "@/modules/inventory/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("inventory.view");
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const movements = await listStockMovements(search);
    return NextResponse.json({ movements });
  } catch (error) {
    return errorResponse(error);
  }
}
