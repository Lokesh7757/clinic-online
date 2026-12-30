import { ZodError } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import {
  createMasterRecord,
  isMasterCategory,
  listMasterRecords,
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
  request: Request,
  context: { params: Promise<{ category: string }> },
) {
  try {
    await requirePermission("masters.view");
    const { category } = await context.params;
    if (!isMasterCategory(category)) {
      throw new AppError("Unknown master category.", "INVALID_CATEGORY", 404);
    }
    const { searchParams } = new URL(request.url);
    const result = await listMasterRecords(category, {
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      medicineCategory: searchParams.get("medicineCategory") ?? undefined,
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 20),
    });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ category: string }> },
) {
  try {
    const user = await requirePermission("masters.manage");
    const { category } = await context.params;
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
    const item = await createMasterRecord(category, body, user.id);
    return Response.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
