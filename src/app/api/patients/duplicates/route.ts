import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { findPossibleDuplicates } from "@/modules/patients/service";

export async function POST(request: Request) {
  try {
    await requirePermission("patients.view");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }
    const candidates = await findPossibleDuplicates(body);
    return Response.json({ candidates });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid duplicate check parameters." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
