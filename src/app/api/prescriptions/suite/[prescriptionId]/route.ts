import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";

type RouteContext = { params: Promise<{ prescriptionId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { prescriptionId } = await context.params;
    const deps = getPhase2Deps();
    const prescription = await deps.prescriptionRepo.findById(actor.clinicId, prescriptionId);
    if (!prescription) throw new AppError("Prescription not found.", "PRESCRIPTION_NOT_FOUND", 404);
    const patient = await deps.patientRepo.findById(actor.clinicId, prescription.patientId);
    if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
    assertCanAccessPatient(actor, patient, "view_clinical", deps.adminAccessPolicy);
    return Response.json({ prescription, patient });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { prescriptionId } = await context.params;
    const deps = getPhase2Deps();
    const existing = await deps.prescriptionRepo.findById(actor.clinicId, prescriptionId);
    if (!existing) throw new AppError("Prescription not found.", "PRESCRIPTION_NOT_FOUND", 404);
    const patient = await deps.patientRepo.findById(actor.clinicId, existing.patientId);
    if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
    assertCanAccessPatient(actor, patient, "manage_notes", deps.adminAccessPolicy);
    const prescription = await deps.prescriptionRepo.finalize(actor.clinicId, prescriptionId);
    return Response.json({ prescription });
  } catch (error) {
    return errorResponse(error);
  }
}
