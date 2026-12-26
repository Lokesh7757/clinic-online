import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";
import { updateMedicineOrderService } from "@/modules/ipd/services/ipd-services";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";

type RouteContext = { params: Promise<{ orderId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { orderId } = await context.params;
    const deps = getIpdDeps();
    const order = await deps.ipdRepo.findMedicineOrderById(actor.clinicId, orderId);
    if (!order) throw new AppError("Medicine order not found.", "ORDER_NOT_FOUND", 404);
    const patient = await deps.patientRepo.findById(actor.clinicId, order.patientId);
    if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
    assertCanAccessPatient(actor, patient, "view_clinical", deps.adminAccessPolicy);
    return Response.json({ order });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { orderId } = await context.params;
    const body = await request.json();
    const order = await updateMedicineOrderService(getIpdDeps(), actor, orderId, body);
    return Response.json({ order });
  } catch (error) {
    return errorResponse(error);
  }
}
