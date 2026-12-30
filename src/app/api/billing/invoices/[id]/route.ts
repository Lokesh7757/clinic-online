import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getInvoiceDetail } from "@/modules/billing/sql-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("billing.view");
    const { id } = await context.params;
    const invoice = await getInvoiceDetail(id);
    return Response.json({ invoice });
  } catch (error) {
    return errorResponse(error);
  }
}
