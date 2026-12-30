import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";
import { createBedService } from "@/modules/ipd/services/ipd-services";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const wardId = request.nextUrl.searchParams.get("wardId") ?? undefined;
    const beds = await getIpdDeps().ipdRepo.listBeds(actor.clinicId, wardId);
    return Response.json({ beds });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const bed = await createBedService(getIpdDeps(), actor, body);
    return Response.json({ bed }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
