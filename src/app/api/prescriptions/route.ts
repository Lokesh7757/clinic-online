import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { createPrescription, listPrescriptions } from "@/modules/prescriptions/sql-service";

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
        message: error.issues[0]?.message ?? "Please review the highlighted prescription fields.",
        fields,
      },
    },
    { status: 400 },
  );
}

export async function GET(request: Request) {
  try {
    await requirePermission("prescriptions.view");
    const { searchParams } = new URL(request.url);
    const items = await listPrescriptions({
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      date: searchParams.get("date") ?? undefined,
    });
    return Response.json({ items });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("prescriptions.manage");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }
    const prescription = await createPrescription(body, user.id);
    return Response.json({ prescription }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
