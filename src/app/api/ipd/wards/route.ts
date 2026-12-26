import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";
import { createWardService } from "@/modules/ipd/services/ipd-services";

export async function GET() {
  try {
    const actor = await requireUser();
    const wards = await getIpdDeps().ipdRepo.listWards(actor.clinicId);
    return Response.json({ wards });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const ward = await createWardService(getIpdDeps(), actor, body);
    return Response.json({ ward }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
