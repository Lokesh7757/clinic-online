import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { assertCanManageClinicSettings } from "@/server/policies/patient-policy";
import { createClinicUser } from "@/server/services/phase1-services";

export async function GET() {
  try {
    const actor = await requireUser();
    assertCanManageClinicSettings(actor);
    const users = await getServiceDeps().clinicRepo.listUsers(actor.clinicId);
    return Response.json({ users });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const user = await createClinicUser(getServiceDeps(), actor, body, ipAddress);
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
