import os from "node:os";
import { z, ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import {
  evaluateLicenseEntitlement,
  type SignedLicenseEnvelope,
} from "@/modules/licensing/crypto";
import { readLocalLicenseCache, writeLocalLicenseCache } from "@/modules/licensing/local-store";

const localActivateSchema = z.object({
  activationKey: z.string().trim().min(10, "Enter a valid activation key.").max(64),
  email: z.string().trim().email("Enter the registered email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(200),
});

function getPublicKeyPem(): string {
  const raw = process.env.LICENSING_ED25519_PUBLIC_KEY_PEM;
  if (!raw) {
    throw new Error("LICENSING_ED25519_PUBLIC_KEY_PEM is not configured.");
  }
  return raw.replace(/\\n/g, "\n");
}

function getLicensingApiUrl(request: Request): string {
  const configured = process.env.LICENSING_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  // Fallback to same origin for single-server local/development setups
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
        { status: 400 },
      );
    }

    const parsed = localActivateSchema.parse(body);
    const cache = readLocalLicenseCache();
    const publicKeyPem = getPublicKeyPem();
    const apiBase = getLicensingApiUrl(request);

    const centralRes = await fetch(`${apiBase}/api/licensing/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        activationKey: parsed.activationKey,
        email: parsed.email,
        password: parsed.password,
        deviceId: cache.deviceId,
        deviceLabel: os.hostname().slice(0, 120),
        appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0",
      }),
      cache: "no-store",
    });

    const centralData = (await centralRes.json().catch(() => null)) as {
      envelope?: SignedLicenseEnvelope;
      error?: { code?: string; message?: string };
    } | null;

    if (!centralRes.ok || !centralData?.envelope) {
      return Response.json(
        {
          error: {
            code: centralData?.error?.code ?? "ACTIVATION_FAILED",
            message: centralData?.error?.message ?? "Could not activate this device. Please check your details and try again.",
          },
        },
        { status: centralRes.status >= 400 ? centralRes.status : 502 },
      );
    }

    const nowIso = new Date().toISOString();
    const evaluation = evaluateLicenseEntitlement({
      envelope: centralData.envelope,
      publicKeyPem,
      expectedDeviceId: cache.deviceId,
      lastVerifiedAtIso: nowIso,
      lastSeenClockIso: nowIso,
      isOnlineVerified: true,
    });

    if (!evaluation.allowed) {
      return Response.json(
        { error: { code: evaluation.status, message: evaluation.message } },
        { status: 403 },
      );
    }

    writeLocalLicenseCache({
      deviceId: cache.deviceId,
      envelope: centralData.envelope,
      lastVerifiedAt: nowIso,
      lastSeenClock: nowIso,
    });

    return Response.json({
      activated: true,
      clinicName: centralData.envelope.payload.clinicName,
      planName: centralData.envelope.payload.planName,
      expiryDate: centralData.envelope.payload.expiryDate,
      evaluation,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const issue of error.issues) {
        const key = issue.path[0] ? String(issue.path[0]) : "form";
        if (!fields[key]) fields[key] = issue.message;
      }
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: "Please check your activation details.", fields } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
