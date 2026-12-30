import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listBatches } from "@/modules/inventory/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("inventory.view");
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const expiryStatus = searchParams.get("expiryStatus") ?? "";
    const batches = await listBatches(search, expiryStatus);
    return NextResponse.json({ batches });
  } catch (error) {
    return errorResponse(error);
  }
}
