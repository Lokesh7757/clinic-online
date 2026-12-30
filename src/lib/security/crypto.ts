import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";

export function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

/**
 * Verifies an Ed25519 signature over a canonical UTF-8 payload string.
 * Only the public key is ever embedded/configured in the local clinic application.
 */
export function verifyEd25519Signature(
  canonicalPayload: string,
  signatureBase64: string,
  publicKeyPem: string,
): boolean {
  try {
    const publicKey = createPublicKey(publicKeyPem.replace(/\\n/g, "\n"));
    if (publicKey.asymmetricKeyType !== "ed25519") return false;
    const signature = Buffer.from(signatureBase64, "base64");
    if (signature.length !== 64) return false;
    return verify(null, Buffer.from(canonicalPayload, "utf8"), publicKey, signature);
  } catch {
    return false;
  }
}
