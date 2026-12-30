import { ZodError } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import {
  getMasterRecord,
  isMasterCategory,
  updateMasterRecord,
} from "@/modules/masters/sql-service";

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "form";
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
  context: { params: Promise<{ category: string; id: string }> },
) {
  try {
    await requirePermission("masters.view");
    const { category, id } = await context.params;
    if (!isMasterCategory(category)) {
      throw new AppError("Unknown master category.", "INVALID_CATEGORY", 404);
    }
    const item = await getMasterRecord(category, id);
    return Response.json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(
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
    const item = await updateMasterRecord(category, id, body, user.id);
    return Response.json({ item });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
