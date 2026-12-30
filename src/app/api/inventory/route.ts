import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getInventoryOverview } from "@/modules/inventory/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("inventory.view");
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const stockStatus = searchParams.get("stockStatus") ?? "";
    const data = await getInventoryOverview(search, stockStatus);
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
