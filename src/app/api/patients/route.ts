import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { createPatient, listPatients } from "@/modules/patients/service";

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

export async function GET(request: Request) {
  try {
    await requirePermission("patients.view");
    const { searchParams } = new URL(request.url);
    const result = await listPatients({
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      gender: searchParams.get("gender") ?? undefined,
      bloodGroup: searchParams.get("bloodGroup") ?? undefined,
      registeredFrom: searchParams.get("registeredFrom") ?? undefined,
      registeredTo: searchParams.get("registeredTo") ?? undefined,
      sortBy: searchParams.get("sortBy") ?? undefined,
      sortDir: searchParams.get("sortDir") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("patients.create");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }
    const patient = await createPatient(body, user.id);
    return Response.json({ patient }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
