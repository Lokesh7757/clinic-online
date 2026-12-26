import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase3Deps } from "@/modules/localization/repositories/container";
import {
  assertCanManageTemplate,
  isClinicAdmin,
  updatePrescriptionTemplateService,
} from "@/modules/localization/services/phase3-services";

type RouteContext = { params: Promise<{ templateId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { templateId } = await context.params;
    const template = await getPhase3Deps().templateRepo.findTemplateById(
      actor.clinicId,
      templateId,
    );
    if (!template) {
      throw new AppError("Template not found.", "TEMPLATE_NOT_FOUND", 404);
    }
    if (
      template.scope === "DOCTOR" &&
      template.ownerDoctorId !== actor.id &&
      !isClinicAdmin(actor)
    ) {
      throw new AppError("Forbidden.", "FORBIDDEN", 403);
    }
    return Response.json({ template });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { templateId } = await context.params;
    const body = await request.json();
    const template = await updatePrescriptionTemplateService(
      getPhase3Deps(),
      actor,
      templateId,
      body,
    );
    return Response.json({ template });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { templateId } = await context.params;
    const deps = getPhase3Deps();
    const existing = await deps.templateRepo.findTemplateById(actor.clinicId, templateId);
    if (!existing) {
      throw new AppError("Template not found.", "TEMPLATE_NOT_FOUND", 404);
    }
    assertCanManageTemplate(actor, existing);
    await deps.templateRepo.deactivateTemplate(actor.clinicId, templateId, actor.id);
    return Response.json({ deactivated: true });
  } catch (error) {
    return errorResponse(error);
  }
}
