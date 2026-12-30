import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { editPatientNote, getAuthorizedPatient } from "@/server/services/phase1-services";

type RouteContext = { params: Promise<{ id: string; noteId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId, noteId } = await context.params;
    const deps = getServiceDeps();
    await getAuthorizedPatient(deps, actor, patientId, "view_clinical");
    const revisions = await deps.noteRepo.listRevisions(actor.clinicId, patientId, noteId);
    return Response.json({ revisions });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId, noteId } = await context.params;
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const note = await editPatientNote(getServiceDeps(), actor, patientId, noteId, body, ipAddress);
    return Response.json({ note });
  } catch (error) {
    return errorResponse(error);
  }
}
