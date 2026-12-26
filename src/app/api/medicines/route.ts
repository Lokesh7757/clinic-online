import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { createMedicineService, listMedicinesService } from "@/server/services/phase2-services";
import type { DosageForm } from "@/types/phase2";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const sp = request.nextUrl.searchParams;
    const medicines = await listMedicinesService(getPhase2Deps(), actor, {
      q: sp.get("q") ?? undefined,
      companyId: sp.get("companyId") ?? undefined,
      dosageForm: (sp.get("dosageForm") as DosageForm | null) ?? undefined,
      activeOnly: sp.get("activeOnly") === "true",
    });
    return Response.json({ medicines });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const medicine = await createMedicineService(getPhase2Deps(), actor, body);
    return Response.json({ medicine }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
