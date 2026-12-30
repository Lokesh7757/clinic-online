import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getPatientById, updatePatient } from "@/modules/patients/service";

type RouteContext = { params: Promise<{ id: string }> };

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "form";
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return Response.json(
    {
      error: {
        code: "VALIDATION_ERROR",
        message: "Please review the highlighted patient details.",
        fields,
      },
    },
    { status: 400 },
  );
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requirePermission("patients.view");
    const { id } = await context.params;
    const detail = await getPatientById(id);
    return Response.json(detail);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requirePermission("patients.update");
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
    const patient = await updatePatient(id, body, user.id);
    return Response.json({ patient });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
