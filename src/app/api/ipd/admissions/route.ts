import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";
import { createAdmissionService } from "@/modules/ipd/services/ipd-services";
import type { AdmissionStatus } from "@/modules/ipd/types";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const statusParam = request.nextUrl.searchParams.get("status") as AdmissionStatus | null;
    const doctorId = actor.role === "DOCTOR" ? actor.id : undefined;
    const admissions = await getIpdDeps().ipdRepo.listAdmissions(actor.clinicId, {
      status: statusParam ?? undefined,
      doctorId,
    });
    return Response.json({ admissions });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const admission = await createAdmissionService(getIpdDeps(), actor, body);
    return Response.json({ admission }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
