import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SignedLicenseEnvelope } from "./crypto";

export interface LocalLicenseCache {
  deviceId: string;
  envelope: SignedLicenseEnvelope | null;
  lastVerifiedAt: string | null;
  lastSeenClock: string | null;
}

function getCacheFilePath(): string {
  const custom = process.env.LICENSE_CACHE_PATH?.trim();
  if (custom) return custom;
  return path.join(process.cwd(), ".clinic-license.json");
}

export function readLocalLicenseCache(): LocalLicenseCache {
  const filePath = getCacheFilePath();
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as LocalLicenseCache;
      if (parsed && typeof parsed.deviceId === "string" && parsed.deviceId.length >= 16) {
        return parsed;
      }
    } catch {
      // Corrupt cache falls through to safe empty structure with new deviceId
    }
  }

  return {
    deviceId: crypto.randomUUID(),
    envelope: null,
    lastVerifiedAt: null,
    lastSeenClock: null,
  };
}

export function writeLocalLicenseCache(cache: LocalLicenseCache): void {
  const filePath = getCacheFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cache, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}
