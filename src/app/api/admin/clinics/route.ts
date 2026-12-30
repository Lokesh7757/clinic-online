import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requireSuperAdmin } from "@/modules/licensing/admin-auth";
import { createClinicWithProvisioning, listClinics } from "@/modules/licensing/service";

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return Response.json(
    { error: { code: "VALIDATION_ERROR", message: "Please review the highlighted clinic details.", fields } },
    { status: 400 },
  );
}

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const status = searchParams.get("status") ?? "";
    const clinics = await listClinics(search, status);
    return Response.json({ clinics });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }

    const result = await createClinicWithProvisioning(body, admin.adminId);
    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
