import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { updateClinicProfile } from "@/server/services/phase1-services";

export async function GET() {
  try {
    const actor = await requireUser();
    const clinic = await getServiceDeps().clinicRepo.findById(actor.clinicId);
    if (!clinic) throw new AppError("Clinic not found.", "CLINIC_NOT_FOUND", 404);
    return Response.json({ clinic });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const clinic = await updateClinicProfile(getServiceDeps(), actor, body, ipAddress);
    return Response.json({ clinic });
  } catch (error) {
    return errorResponse(error);
  }
}
