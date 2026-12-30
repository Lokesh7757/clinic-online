import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import {
  LANGUAGE_CONFIG,
  SUPPORTED_LANGUAGE_CODES,
} from "@/modules/localization/config/languages";
import { getPhase3Deps } from "@/modules/localization/repositories/container";

export async function GET() {
  try {
    const actor = await requireUser();
    const settings = await getPhase3Deps().localizationRepo.getLanguageSettings(actor.clinicId);
    const byCode = new Map(settings.map((s) => [s.languageCode, s]));

    const languages = SUPPORTED_LANGUAGE_CODES.map((code) => ({
      ...LANGUAGE_CONFIG[code],
      isEnabled: code === "en" ? true : (byCode.get(code)?.isEnabled ?? true),
    }));

    return Response.json({ languages });
  } catch (error) {
    return errorResponse(error);
  }
}
