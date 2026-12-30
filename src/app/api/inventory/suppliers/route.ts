import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { createSupplier, listSuppliers } from "@/modules/inventory/sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("inventory.view");
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const status = searchParams.get("status") ?? "";
    const suppliers = await listSuppliers(search, status);
    return NextResponse.json({ suppliers });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requirePermission("inventory.manage");
    const body = await request.json();
    const supplier = await createSupplier(body);
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
