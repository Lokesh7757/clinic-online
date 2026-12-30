import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import {
  getPrescriptionDetail,
  updatePrescriptionDraft,
} from "@/modules/prescriptions/sql-service";

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return Response.json(
    {
      error: {
        code: "VALIDATION_ERROR",
        message: error.issues[0]?.message ?? "Please review the highlighted fields.",
        fields,
      },
    },
    { status: 400 },
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("prescriptions.view");
    const { id } = await context.params;
    const prescription = await getPrescriptionDetail(id);
    return Response.json({ prescription });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("prescriptions.manage");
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
    const prescription = await updatePrescriptionDraft(id, body);
    return Response.json({ prescription });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
