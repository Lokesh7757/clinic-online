import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/modules/licensing/rate-limit";
import { activateLicenseDevice } from "@/modules/licensing/service";

function validationErrorResponse(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "form";
    if (!fields[key]) fields[key] = issue.message;
  }
  return Response.json(
    { error: { code: "VALIDATION_ERROR", message: "Please check your activation details.", fields } },
    { status: 400 },
  );
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`license-activate:${ip}`, 15, 15 * 60_000)) {
      return Response.json(
        { error: { code: "RATE_LIMITED", message: "Too many activation attempts. Please try again later." } },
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

    const envelope = await activateLicenseDevice(body);
    return Response.json({ envelope });
  } catch (error) {
    if (error instanceof ZodError) return validationErrorResponse(error);
    return errorResponse(error);
  }
}
