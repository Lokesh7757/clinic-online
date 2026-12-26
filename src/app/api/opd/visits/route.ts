import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { createOpdVisitService, listOpdVisitsService } from "@/server/services/phase2-services";
import type { VisitStatus } from "@/types/phase2";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const sp = request.nextUrl.searchParams;
    const visits = await listOpdVisitsService(getPhase2Deps(), actor, {
      businessDate: sp.get("businessDate") ?? undefined,
      doctorId: sp.get("doctorId") ?? undefined,
      status: (sp.get("status") as VisitStatus | null) ?? undefined,
    });
    return Response.json({ visits });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const visit = await createOpdVisitService(getPhase2Deps(), actor, body);
    return Response.json({ visit }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
