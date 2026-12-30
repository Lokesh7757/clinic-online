import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { createOpdVisit, listOpdVisits } from "@/modules/opd/sql-service";

export async function GET(request: Request) {
  try {
    await requirePermission("opd.view");
    const { searchParams } = new URL(request.url);
    const result = await listOpdVisits({
      date: searchParams.get("date") ?? undefined,
      status: searchParams.get("status") ?? undefined,
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid OPD query parameters." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("opd.manage");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }
    const visit = await createOpdVisit(body, user.id);
    return Response.json({ visit }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: "Please provide a valid patient and visit details." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
