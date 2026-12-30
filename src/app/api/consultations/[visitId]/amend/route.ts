import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { amendFinalizedConsultation } from "@/modules/consultation/sql-service";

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
        message: error.issues[0]?.message ?? "Please review the amendment details.",
        fields,
      },
    },
    { status: 400 },
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ visitId: string }> },
) {
  try {
    const user = await requirePermission("consultations.manage");
    const { visitId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }

    const workspace = await amendFinalizedConsultation(visitId, body, user.id);
    return Response.json(workspace);
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
