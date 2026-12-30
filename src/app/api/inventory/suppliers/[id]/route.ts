import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { updateSupplier } from "@/modules/inventory/sql-service";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("inventory.manage");
    const { id } = await context.params;
    const body = await request.json();
    const supplier = await updateSupplier(id, body);
    return NextResponse.json({ supplier });
  } catch (error) {
    return errorResponse(error);
  }
}
