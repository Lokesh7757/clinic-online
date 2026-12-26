import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { isSupportedLanguageCode } from "@/modules/localization/config/languages";
import { getPhase3Deps } from "@/modules/localization/repositories/container";
import {
  createPrescriptionTemplateService,
  isClinicAdmin,
} from "@/modules/localization/services/phase3-services";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const sp = request.nextUrl.searchParams;
    const activeOnly = sp.get("activeOnly") === "true";
    const langParam = sp.get("language");
    const languageCode =
      langParam && isSupportedLanguageCode(langParam) ? langParam : undefined;

    const templates = await getPhase3Deps().templateRepo.listTemplates(actor.clinicId, {
      activeOnly,
      languageCode,
      actorId: actor.id,
      includeAllDoctors: isClinicAdmin(actor),
    });

    return Response.json({ templates });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const template = await createPrescriptionTemplateService(getPhase3Deps(), actor, body);
    return Response.json({ template }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
