import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { createSymptomService } from "@/server/services/phase2-services";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const q = request.nextUrl.searchParams.get("q") ?? undefined;
    const activeOnly = request.nextUrl.searchParams.get("activeOnly") === "true";
    const symptoms = await getPhase2Deps().masterRepo.listSymptoms(actor.clinicId, q, activeOnly);
    return Response.json({ symptoms });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const symptom = await createSymptomService(getPhase2Deps(), actor, body);
    return Response.json({ symptom }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
