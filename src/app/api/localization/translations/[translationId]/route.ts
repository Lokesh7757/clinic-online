import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { isSupportedLanguageCode } from "@/modules/localization/config/languages";
import { getPhase3Deps } from "@/modules/localization/repositories/container";
import { updateTranslationService } from "@/modules/localization/services/phase3-services";
import { resolveTranslations } from "@/modules/localization/services/translation-service";

type RouteContext = { params: Promise<{ translationId: string }> };

/**
 * Dual-purpose dynamic segment required by Next.js App Router:
 * - GET treats segment as language code ('en' | 'hi' | 'mr' | 'kn') and returns the resolved dictionary bundle.
 * - PUT treats segment as a translation value UUID and updates it with revision history.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { translationId } = await context.params;
    if (!isSupportedLanguageCode(translationId)) {
      throw new AppError("Unsupported language code.", "UNSUPPORTED_LANGUAGE", 400);
    }
    const entries = await getPhase3Deps().localizationRepo.listTranslations(actor.clinicId);
    const bundle = resolveTranslations(translationId, entries, true);
    return Response.json({ bundle });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { translationId } = await context.params;
    const body = await request.json();
    const translation = await updateTranslationService(
      getPhase3Deps(),
      actor,
      translationId,
      body,
    );
    return Response.json({ translation });
  } catch (error) {
    return errorResponse(error);
  }
}
