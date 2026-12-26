import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { dispensePrescriptionService } from "@/server/services/phase2-services";

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const dispensing = await dispensePrescriptionService(getPhase2Deps(), actor, body);
    return Response.json({ dispensing }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
