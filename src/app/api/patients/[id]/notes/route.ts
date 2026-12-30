import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { addPatientNote, getAuthorizedPatient } from "@/server/services/phase1-services";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId } = await context.params;
    const deps = getServiceDeps();
    await getAuthorizedPatient(deps, actor, patientId, "view_clinical");
    const notes = await deps.noteRepo.listByPatient(actor.clinicId, patientId);
    return Response.json({ notes });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId } = await context.params;
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const note = await addPatientNote(getServiceDeps(), actor, patientId, body, ipAddress);
    return Response.json({ note }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
