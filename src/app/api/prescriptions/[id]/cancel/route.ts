import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { cancelPrescription } from "@/modules/prescriptions/sql-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requirePermission("prescriptions.manage");
    const { id } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }
    const prescription = await cancelPrescription(id, body, user.id);
    return Response.json({ prescription });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: error.issues[0]?.message ?? "Cancellation reason required." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
