import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { createAdminSessionToken, setAdminSessionCookie } from "@/modules/licensing/admin-auth";
import { checkRateLimit, getClientIp } from "@/modules/licensing/rate-limit";
import { authenticateSuperAdmin } from "@/modules/licensing/service";

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return Response.json(
    { error: { code: "VALIDATION_ERROR", message: "Please provide valid login credentials.", fields } },
    { status: 400 },
  );
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`admin-login:${ip}`, 10, 15 * 60_000)) {
      return Response.json(
        { error: { code: "RATE_LIMITED", message: "Too many login attempts. Please wait 15 minutes and try again." } },
        { status: 429 },
      );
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

    const admin = await authenticateSuperAdmin(body);
    const token = createAdminSessionToken({
      adminId: admin.adminId,
      email: admin.email,
      name: admin.name,
      role: admin.role as "SUPER_ADMIN" | "SUPPORT_ADMIN",
    });
    await setAdminSessionCookie(token);

    return Response.json({
      admin: {
        adminId: admin.adminId,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
