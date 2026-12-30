import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { voidInvoice } from "@/modules/billing/sql-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("billing.void");
    const { id } = await context.params;
    let body: { reason?: string } = {};
    try {
      body = (await request.json()) as { reason?: string };
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Provide a JSON body with a mandatory void reason." } },
        { status: 400 },
      );
    }
    const invoice = await voidInvoice(id, body.reason, user.id);
    return Response.json({ invoice });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: error.issues[0]?.message ?? "Void reason is required." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
