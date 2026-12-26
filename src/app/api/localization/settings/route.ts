import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase3Deps } from "@/modules/localization/repositories/container";
import { updateClinicLanguageSettingsService } from "@/modules/localization/services/phase3-services";

export async function GET() {
  try {
    const actor = await requireUser();
    const settings = await getPhase3Deps().localizationRepo.getLanguageSettings(actor.clinicId);
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const settings = await updateClinicLanguageSettingsService(getPhase3Deps(), actor, body);
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}
