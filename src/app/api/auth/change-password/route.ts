import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { changeUserPassword } from "@/server/services/phase1-services";

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    await changeUserPassword(getServiceDeps(), actor, body, ipAddress);
    return Response.json({ message: "Password updated successfully." });
  } catch (error) {
    return errorResponse(error);
  }
}
