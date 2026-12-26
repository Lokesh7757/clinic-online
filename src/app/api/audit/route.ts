import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { assertCanManageClinicSettings } from "@/server/policies/patient-policy";

export async function GET() {
  try {
    const actor = await requireUser();
    assertCanManageClinicSettings(actor);
    const logs = await getServiceDeps().auditRepo.listByClinic(actor.clinicId, 100);
    return Response.json({ logs });
  } catch (error) {
    return errorResponse(error);
  }
}
