import { errorResponse } from "@/lib/errors";
import { clearAdminSessionCookie } from "@/modules/licensing/admin-auth";

export async function POST() {
  try {
    await clearAdminSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
