import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import {
  getAuthorizedPatient,
  setAuthorizedPatientActive,
  updateAuthorizedPatient,
} from "@/server/services/phase1-services";

type RouteContext = { params: Promise<{ patientId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { patientId } = await context.params;
    const deps = getServiceDeps();
    const patient = await getAuthorizedPatient(deps, actor, patientId, "view_demographics");

    let includeClinical = true;
    try {
      await getAuthorizedPatient(deps, actor, patientId, "view_clinical");
    } catch {
      includeClinical = false;
    }

    const notes = includeClinical ? await deps.noteRepo.listByPatient(actor.clinicId, patientId) : [];
    const attachments = includeClinical
      ? (await deps.attachmentRepo.listByPatient(actor.clinicId, patientId)).map((att) => {
          const safe = { ...att };
          delete (safe as { storagePath?: string }).storagePath;
          return safe;
        })
      : [];

    return Response.json({
      patient: includeClinical
        ? patient
        : { ...patient, generalMedicalHistory: null, additionalRemarks: null },
      notes,
      attachments,
      includeClinical,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { patientId } = await context.params;
    const body = await request.json();
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const patient = await updateAuthorizedPatient(getServiceDeps(), actor, patientId, body, ipAddress);
    return Response.json({ patient });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { patientId } = await context.params;
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const reactivate = request.nextUrl.searchParams.get("reactivate") === "true";
    const patient = await setAuthorizedPatientActive(
      getServiceDeps(),
      actor,
      patientId,
      reactivate,
      ipAddress,
    );
    return Response.json({ patient });
  } catch (error) {
    return errorResponse(error);
  }
}
