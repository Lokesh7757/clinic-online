import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { DEFAULT_PRINT_CONFIG } from "@/modules/localization/config/languages";
import { getPhase3Deps } from "@/modules/localization/repositories/container";
import { updateClinicPrescriptionSettingsService } from "@/modules/localization/services/phase3-services";

export async function GET() {
  try {
    const actor = await requireUser();
    const settings = await getPhase3Deps().settingsRepo.getSettings(actor.clinicId);
    return Response.json({
      settings: settings ?? {
        clinicId: actor.clinicId,
        clinicDisplayName: "Clinic",
        clinicAddress: null,
        clinicPhone: null,
        clinicEmail: null,
        clinicRegistrationDetails: null,
        logoStorageKey: null,
        logoMimeType: null,
        logoWidth: null,
        logoHeight: null,
        headerText: null,
        footerText: null,
        doctorDisplayName: actor.fullName,
        doctorQualifications: null,
        doctorRegistrationNumber: null,
        signatureStorageKey: null,
        printConfig: DEFAULT_PRINT_CONFIG,
        updatedBy: null,
        updatedAt: new Date(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const settings = await updateClinicPrescriptionSettingsService(
      getPhase3Deps(),
      actor,
      body,
    );
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}
