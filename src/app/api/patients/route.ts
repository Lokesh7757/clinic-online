import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { listPatients, registerPatient } from "@/server/services/phase1-services";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const result = await listPatients(getServiceDeps(), actor, params);
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = (await request.json()) as Record<string, unknown>;
    const confirmDuplicate = Boolean(body.confirmDuplicate);
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

    const result = await registerPatient(getServiceDeps(), actor, body, {
      confirmDuplicate,
      ipAddress,
    });

    if (result.duplicateWarning) {
      return Response.json(
        {
          warning: "DUPLICATE_CANDIDATES",
          message: "Similar patient record(s) already exist. Review before continuing.",
          duplicates: result.duplicateWarning.map((p) => ({
            id: p.id,
            patientNumber: p.patientNumber,
            fullName: p.fullName,
            phone: p.phone,
            gender: p.gender,
            age: p.age,
          })),
        },
        { status: 409 },
      );
    }

    return Response.json({ patient: result.patient }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
