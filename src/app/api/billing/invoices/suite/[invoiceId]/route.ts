import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { assertCanAccessPatient } from "@/server/policies/patient-policy";

type RouteContext = { params: Promise<{ invoiceId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { invoiceId } = await context.params;
    const deps = getPhase2Deps();
    const invoice = await deps.billingRepo.findInvoiceById(actor.clinicId, invoiceId);
    if (!invoice) throw new AppError("Invoice not found.", "INVOICE_NOT_FOUND", 404);
    const patient = await deps.patientRepo.findById(actor.clinicId, invoice.patientId);
    if (!patient) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
    assertCanAccessPatient(actor, patient, "view_demographics", deps.adminAccessPolicy);
    return Response.json({ invoice, patient });
  } catch (error) {
    return errorResponse(error);
  }
}
