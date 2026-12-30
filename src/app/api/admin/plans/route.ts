import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requireSuperAdmin } from "@/modules/licensing/admin-auth";
import { createSubscriptionPlan, listSubscriptionPlans } from "@/modules/licensing/service";

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return Response.json(
    { error: { code: "VALIDATION_ERROR", message: "Please review the highlighted plan details.", fields } },
    { status: 400 },
  );
}

export async function GET() {
  try {
    await requireSuperAdmin();
    const plans = await listSubscriptionPlans();
    return Response.json({ plans });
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

    const plan = await createSubscriptionPlan(body, admin.adminId);
    return Response.json({ plan }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
