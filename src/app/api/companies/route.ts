import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { createCompanyService } from "@/server/services/phase2-services";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const q = request.nextUrl.searchParams.get("q") ?? undefined;
    const activeOnly = request.nextUrl.searchParams.get("activeOnly") === "true";
    const companies = await getPhase2Deps().masterRepo.listCompanies(actor.clinicId, q, activeOnly);
    return Response.json({ companies });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const company = await createCompanyService(getPhase2Deps(), actor, body);
    return Response.json({ company }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
