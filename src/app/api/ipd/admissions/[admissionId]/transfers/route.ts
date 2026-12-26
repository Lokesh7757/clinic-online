import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";
import { createTransferService } from "@/modules/ipd/services/ipd-services";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";

type RouteContext = { params: Promise<{ admissionId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { admissionId } = await context.params;
    const deps = getIpdDeps();
    const admission = await deps.ipdRepo.findAdmissionById(actor.clinicId, admissionId);
    if (!admission) throw new AppError("Admission not found.", "ADMISSION_NOT_FOUND", 404);
    const patient = await deps.patientRepo.findById(actor.clinicId, admission.patientId);
    if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
    assertCanAccessPatient(actor, patient, "view_demographics", deps.adminAccessPolicy);
    const transfers = await deps.ipdRepo.listTransfers(actor.clinicId, admissionId);
    return Response.json({ transfers });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { admissionId } = await context.params;
    const body = await request.json();
    const transfer = await createTransferService(getIpdDeps(), actor, admissionId, body);
    return Response.json({ transfer }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
