import { evaluateLicenseEntitlement } from "@/modules/licensing/crypto";
import { readLocalLicenseCache, writeLocalLicenseCache } from "@/modules/licensing/local-store";

export async function GET() {
  const cache = readLocalLicenseCache();
  const publicKeyRaw = process.env.LICENSING_ED25519_PUBLIC_KEY_PEM;

  if (!cache.envelope) {
    return Response.json({
      activated: false,
      deviceId: cache.deviceId,
      evaluation: null,
      clinic: null,
    });
  }

  if (!publicKeyRaw) {
    return Response.json(
      {
        activated: false,
        deviceId: cache.deviceId,
        error: {
          code: "SERVER_MISCONFIGURED",
          message: "License public verification key is not configured.",
        },
      },
      { status: 500 },
    );
  }

  const publicKeyPem = publicKeyRaw.replace(/\\n/g, "\n");
  const now = new Date();
  const evaluation = evaluateLicenseEntitlement({
    envelope: cache.envelope,
    publicKeyPem,
    expectedDeviceId: cache.deviceId,
    now,
    lastVerifiedAtIso: cache.lastVerifiedAt,
    lastSeenClockIso: cache.lastSeenClock,
    offlineGraceDays: Number(process.env.LICENSING_OFFLINE_GRACE_DAYS ?? 7) || 7,
    isOnlineVerified: false,
  });

  // Update high-water clock mark only if time moved forward
  if (!cache.lastSeenClock || now.getTime() > new Date(cache.lastSeenClock).getTime()) {
    writeLocalLicenseCache({
      ...cache,
      lastSeenClock: now.toISOString(),
    });
  }

  return Response.json({
    activated: true,
    deviceId: cache.deviceId,
    lastVerifiedAt: cache.lastVerifiedAt,
    clinic: {
      clinicId: cache.envelope.payload.clinicId,
      clinicName: cache.envelope.payload.clinicName,
      planName: cache.envelope.payload.planName,
      startDate: cache.envelope.payload.startDate,
      expiryDate: cache.envelope.payload.expiryDate,
      permittedModules: cache.envelope.payload.permittedModules,
      maxDevices: cache.envelope.payload.maxDevices,
    },
    evaluation,
  });
}
