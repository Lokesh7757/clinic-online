import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { getAuthorizedPatient, uploadPatientAttachment } from "@/server/services/phase1-services";
import type { AttachmentType } from "@/types/phase1";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId } = await context.params;
    const deps = getServiceDeps();
    await getAuthorizedPatient(deps, actor, patientId, "view_clinical");
    const attachments = (await deps.attachmentRepo.listByPatient(actor.clinicId, patientId)).map(
      (att) => {
        const safe = { ...att };
        delete (safe as { storagePath?: string }).storagePath;
        return safe;
      },
    );
    return Response.json({ attachments });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("Please select a file to upload.", "MISSING_FILE", 400);
    }

    const rawType = String(formData.get("attachmentType") ?? "PRESCRIPTION_IMAGE");
    const attachmentType: AttachmentType =
      rawType === "LAB_REPORT" || rawType === "OTHER" ? rawType : "PRESCRIPTION_IMAGE";

    const buffer = Buffer.from(await file.arrayBuffer());
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

    const record = await uploadPatientAttachment(
      getServiceDeps(),
      actor,
      patientId,
      buffer,
      file.name,
      file.type,
      attachmentType,
      ipAddress,
    );

    const safeRecord = { ...record };
    delete (safeRecord as { storagePath?: string }).storagePath;
    return Response.json({ attachment: safeRecord }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
