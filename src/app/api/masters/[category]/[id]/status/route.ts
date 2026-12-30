import { ZodError } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { isMasterCategory, toggleMasterStatus } from "@/modules/masters/sql-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ category: string; id: string }> },
) {
  try {
    const user = await requirePermission("masters.manage");
    const { category, id } = await context.params;
    if (!isMasterCategory(category)) {
      throw new AppError("Unknown master category.", "INVALID_CATEGORY", 404);
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }
    const item = await toggleMasterStatus(category, id, body, user.id);
    return Response.json({ item });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid status update payload." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
