import { NextRequest } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getServiceDeps } from "@/server/container";
import { downloadPatientAttachment, getAuthorizedPatient } from "@/server/services/phase1-services";

type RouteContext = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId, attachmentId } = await context.params;
    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const { record, data } = await downloadPatientAttachment(
      getServiceDeps(),
      actor,
      patientId,
      attachmentId,
      ipAddress,
    );

    const disposition =
      request.nextUrl.searchParams.get("download") === "true" ? "attachment" : "inline";

    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": record.mimeType,
        "Content-Length": String(data.length),
        "Content-Disposition": `${disposition}; filename="${record.fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const actor = await requireUser();
    const { id: patientId, attachmentId } = await context.params;
    const deps = getServiceDeps();
    await getAuthorizedPatient(deps, actor, patientId, "manage_attachments");

    const archived = await deps.attachmentRepo.archive(actor.clinicId, patientId, attachmentId);
    if (!archived) {
      throw new AppError("Attachment not found.", "ATTACHMENT_NOT_FOUND", 404);
    }

    const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    await deps.auditRepo.write({
      clinicId: actor.clinicId,
      userId: actor.id,
      action: "ATTACHMENT_ARCHIVED",
      entityType: "PatientAttachment",
      entityId: attachmentId,
      description: `Archived attachment ${archived.fileName}.`,
      ipAddress,
    });

    return Response.json({ message: "Attachment archived." });
  } catch (error) {
    return errorResponse(error);
  }
}
