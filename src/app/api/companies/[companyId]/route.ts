import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { updateCompanyService } from "@/server/services/phase2-services";

type RouteContext = { params: Promise<{ companyId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { companyId } = await context.params;
    const body = await request.json();
    const company = await updateCompanyService(getPhase2Deps(), actor, companyId, body);
    return Response.json({ company });
  } catch (error) {
    return errorResponse(error);
  }
}
