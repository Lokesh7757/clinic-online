import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { isSupportedLanguageCode } from "@/modules/localization/config/languages";
import { getPhase3Deps } from "@/modules/localization/repositories/container";
import { createTranslationService } from "@/modules/localization/services/phase3-services";
import { DEFAULT_TRANSLATION_KEYS } from "@/modules/localization/translations/defaults";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const langParam = request.nextUrl.searchParams.get("language");
    const languageCode =
      langParam && isSupportedLanguageCode(langParam) ? langParam : undefined;
    const deps = getPhase3Deps();
    const [translations, revisions] = await Promise.all([
      deps.localizationRepo.listTranslations(actor.clinicId, languageCode),
      deps.localizationRepo.listRevisions(actor.clinicId),
    ]);
    return Response.json({
      translations,
      defaults: DEFAULT_TRANSLATION_KEYS,
      revisions,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const translation = await createTranslationService(getPhase3Deps(), actor, body);
    return Response.json({ translation }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
