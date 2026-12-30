import { NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { resolveClinicPaths } from "@/lib/ops/paths";
import { requireUser } from "@/lib/require-user";
import { LocalFilesystemStorageProvider } from "@/lib/storage/file-storage";

const ALLOWED_ASSET_TYPES = new Set(["clinic-logo", "doctor-signature"]);

export async function GET(
  request: Request,
  context: { params: Promise<{ assetType: string; fileName: string }> },
) {
  try {
    const actor = await requireUser();
    const { assetType, fileName } = await context.params;
    const url = new URL(request.url);
    const targetDoctorId = url.searchParams.get("doctorId")?.trim() || actor.id;

    if (!ALLOWED_ASSET_TYPES.has(assetType)) {
      throw new AppError("Invalid asset type.", "INVALID_ASSET_TYPE", 400);
    }
    if (!/^[a-f0-9\-]+\.(jpg|png)$/i.test(fileName)) {
      throw new AppError("Invalid asset filename.", "INVALID_FILE_NAME", 400);
    }

    const safeClinic = actor.clinicId.replace(/[^a-zA-Z0-9\-]/g, "");
    const scopeFolder = (assetType === "clinic-logo" ? "branding-logo" : `branding-sig-${targetDoctorId}`).replace(
      /[^a-zA-Z0-9\-]/g,
      "",
    );
    const storageKey = `${safeClinic}/${scopeFolder}/${fileName}`;
    const paths = resolveClinicPaths();
    const storage = new LocalFilesystemStorageProvider(paths.attachmentsDir);
    const buffer = await storage.read(storageKey);

    const contentType = fileName.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
