import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { toggleSupplierStatus } from "@/modules/inventory/sql-service";

const statusSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("inventory.manage");
    const { id } = await context.params;
    const body = statusSchema.parse(await request.json());
    const result = await toggleSupplierStatus(id, body.isActive);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
