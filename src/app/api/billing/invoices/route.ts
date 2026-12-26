import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { shouldScopePatientQueryToOwner } from "@/server/policies/patient-policy";
import { createInvoiceService } from "@/server/services/phase2-services";

export async function GET() {
  try {
    const actor = await requireUser();
    const deps = getPhase2Deps();
    const ownerScope = shouldScopePatientQueryToOwner(actor, deps.adminAccessPolicy) ? actor.id : undefined;
    const invoices = await deps.billingRepo.listInvoices(actor.clinicId, ownerScope);
    return Response.json({ invoices });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const invoice = await createInvoiceService(getPhase2Deps(), actor, body);
    return Response.json({ invoice }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
