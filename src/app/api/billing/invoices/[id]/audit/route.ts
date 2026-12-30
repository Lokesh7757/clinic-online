import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listInvoiceAuditLogs } from "@/modules/billing/advanced-sql-service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("billing.view");
    const { id } = await context.params;
    const logs = await listInvoiceAuditLogs(id);
    return NextResponse.json({ logs });
  } catch (error) {
    return errorResponse(error);
  }
}
