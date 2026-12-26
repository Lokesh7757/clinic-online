import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";
import { recordVitalsService, saveConsultationService } from "@/server/services/phase2-services";

type RouteContext = { params: Promise<{ visitId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { visitId } = await context.params;
    const deps = getPhase2Deps();
    const visit = await deps.opdRepo.findVisitById(actor.clinicId, visitId);
    if (!visit) throw new AppError("Visit not found.", "VISIT_NOT_FOUND", 404);
    const patient = await deps.patientRepo.findById(actor.clinicId, visit.patientId);
    if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
    assertCanAccessPatient(actor, patient, "view_clinical", deps.adminAccessPolicy);

    const [consultation, vitals, history, prescriptions] = await Promise.all([
      deps.consultationRepo.findByVisitId(actor.clinicId, visitId),
      deps.consultationRepo.listVitalsByPatient(actor.clinicId, patient.id),
      deps.consultationRepo.listByPatient(actor.clinicId, patient.id),
      deps.prescriptionRepo.listByPatient(actor.clinicId, patient.id),
    ]);
    return Response.json({ visit, patient, consultation, vitals, history, prescriptions });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { visitId } = await context.params;
    const body = await request.json();
    const consultation = await saveConsultationService(getPhase2Deps(), actor, visitId, body);
    return Response.json({ consultation });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { visitId } = await context.params;
    const body = await request.json();
    const vitals = await recordVitalsService(getPhase2Deps(), actor, visitId, body);
    return Response.json({ vitals }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
