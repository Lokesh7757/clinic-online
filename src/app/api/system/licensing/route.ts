import { NextResponse } from "next/server";
import os from "node:os";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getEnv } from "@/lib/env";
import { sha256Hex } from "@/lib/security/crypto";

export async function GET() {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can view detailed licensing diagnostics.", "FORBIDDEN", 403);
    }

    const env = getEnv();
    const configured = Boolean(env.LICENSE_SERVICE_URL && env.LICENSE_PUBLIC_KEY_PEM);
    const deviceFingerprint = sha256Hex(`${os.hostname()}|${os.platform()}|${os.arch()}`).slice(0, 16);

    return NextResponse.json({
      state: configured ? "CONFIGURED_PENDING_CLOUD_DEPLOYMENT" : "PENDING",
      cloudServiceConfigured: Boolean(env.LICENSE_SERVICE_URL),
      publicKeyConfigured: Boolean(env.LICENSE_PUBLIC_KEY_PEM),
      verificationAlgorithm: "Ed25519",
      offlineGraceDays: env.LICENSE_OFFLINE_GRACE_DAYS,
      expiryMode: env.LICENSE_EXPIRY_MODE,
      deviceIdentifierPreview: `dev_${deviceFingerprint}`,
      patientDataShared: false,
      allowedMetadataOnly: [
        "clinicCode",
        "licenseId",
        "deviceIdentifier",
        "status",
        "activatedAt",
        "expiresAt",
        "maxDoctors",
      ],
      notes:
        "No fake or hardcoded production licenses are used. Configure LICENSE_SERVICE_URL and LICENSE_PUBLIC_KEY_PEM after deploying the separate Cloud Licensing Service.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
