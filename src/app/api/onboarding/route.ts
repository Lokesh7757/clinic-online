import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { getServiceDeps } from "@/server/container";
import { registerClinicOnboarding } from "@/server/services/phase1-services";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const deps = getServiceDeps();
    const { clinic, user } = await registerClinicOnboarding(deps, body, ipAddress);

    return Response.json(
      {
        message: "Clinic registration submitted and awaiting administrator approval.",
        clinic: {
          id: clinic.id,
          clinicName: clinic.clinicName,
          clinicCode: clinic.clinicCode,
          status: clinic.status,
        },
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          status: user.status,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
