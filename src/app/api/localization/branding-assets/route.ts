import { NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { resolveClinicPaths } from "@/lib/ops/paths";
import { requireUser } from "@/lib/require-user";
import {
  LocalFilesystemStorageProvider,
  validateAttachmentBuffer,
} from "@/lib/storage/file-storage";
import { writeStructuredLog } from "@/lib/ops/logger";
import { getServiceDeps } from "@/server/container";

const MAX_BRANDING_BYTES = 2 * 1024 * 1024; // 2 MB limit for logos & signatures
const ALLOWED_ASSET_TYPES = new Set(["clinic-logo", "doctor-signature"]);

function getBrandingStorage(): LocalFilesystemStorageProvider {
  const paths = resolveClinicPaths();
  return new LocalFilesystemStorageProvider(paths.attachmentsDir);
}

export async function POST(request: Request) {
  try {
    const actor = await requireUser();
    const formData = await request.formData();
    const assetType = String(formData.get("assetType") ?? "").trim();
    const file = formData.get("file");

    if (!ALLOWED_ASSET_TYPES.has(assetType)) {
      throw new AppError("assetType must be clinic-logo or doctor-signature.", "INVALID_ASSET_TYPE", 400);
    }

    // Authorization: clinic logos require CLINIC_ADMIN; signatures allow CLINIC_ADMIN or owning DOCTOR.
    if (assetType === "clinic-logo" && actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can upload or replace the clinic logo.", "FORBIDDEN", 403);
    }
    const targetDoctorId = String(formData.get("doctorId") ?? actor.id).trim() || actor.id;
    if (
      assetType === "doctor-signature" &&
      actor.role !== "CLINIC_ADMIN" &&
      (actor.role !== "DOCTOR" || targetDoctorId !== actor.id)
    ) {
      throw new AppError("You cannot modify another doctor's signature.", "FORBIDDEN", 403);
    }

    if (!(file instanceof File)) {
      throw new AppError("Image file is required.", "MISSING_FILE", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    // Magic-byte validation: only JPG/PNG allowed for branding assets (no PDFs or executables).
    const validated = validateAttachmentBuffer(buffer, file.type, {
      maxBytes: MAX_BRANDING_BYTES,
      allowPdf: false,
    });

    const scopeFolder = assetType === "clinic-logo" ? "branding-logo" : `branding-sig-${targetDoctorId}`;
    const storage = getBrandingStorage();
    const saved = await storage.save(
      actor.clinicId,
      scopeFolder,
      buffer,
      validated.extension,
      validated.mimeType,
    );

    writeStructuredLog("info", "startup", "Branding asset uploaded.", {
      clinicId: actor.clinicId,
      assetType,
      mimeType: saved.mimeType,
      fileSize: saved.fileSize,
    });

    await getServiceDeps()
      .auditRepo.write({
        clinicId: actor.clinicId,
        userId: actor.id,
        action: "BRANDING_ASSET_UPLOADED",
        entityType: "ClinicBranding",
        description: `Uploaded ${assetType} (${saved.fileName}).`,
      })
      .catch(() => {});

    return NextResponse.json(
      {
        assetType,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        fileHash: saved.fileHash,
        previewUrl: `/api/localization/branding-assets/${assetType}/${saved.fileName}`,
      },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireUser();
    const body = (await request.json()) as {
      assetType?: string;
      fileName?: string;
      doctorId?: string;
    };
    const assetType = String(body.assetType ?? "").trim();
    const fileName = String(body.fileName ?? "").trim();
    const targetDoctorId = String(body.doctorId ?? actor.id).trim() || actor.id;

    if (!ALLOWED_ASSET_TYPES.has(assetType)) {
      throw new AppError("Invalid assetType.", "INVALID_ASSET_TYPE", 400);
    }
    if (!/^[a-f0-9\-]+\.(jpg|png)$/i.test(fileName)) {
      throw new AppError("Invalid file name.", "INVALID_FILE_NAME", 400);
    }
    if (assetType === "clinic-logo" && actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can delete the clinic logo.", "FORBIDDEN", 403);
    }
    if (
      assetType === "doctor-signature" &&
      actor.role !== "CLINIC_ADMIN" &&
      (actor.role !== "DOCTOR" || targetDoctorId !== actor.id)
    ) {
      throw new AppError("You cannot delete another doctor's signature.", "FORBIDDEN", 403);
    }

    const safeClinic = actor.clinicId.replace(/[^a-zA-Z0-9\-]/g, "");
    const scopeFolder = (assetType === "clinic-logo" ? "branding-logo" : `branding-sig-${targetDoctorId}`).replace(
      /[^a-zA-Z0-9\-]/g,
      "",
    );
    const storageKey = `${safeClinic}/${scopeFolder}/${fileName}`;
    await getBrandingStorage().remove(storageKey);

    await getServiceDeps()
      .auditRepo.write({
        clinicId: actor.clinicId,
        userId: actor.id,
        action: "BRANDING_ASSET_DELETED",
        entityType: "ClinicBranding",
        description: `Deleted ${assetType} (${fileName}).`,
      })
      .catch(() => {});

    return NextResponse.json({ deleted: true, assetType, fileName });
  } catch (error) {
    return errorResponse(error);
  }
}
