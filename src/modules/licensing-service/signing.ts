import { generateKeyPairSync, sign } from "node:crypto";
import {
  canonicalizeLicensePayload,
  type SignedLicenseEnvelope,
  type SignedLicensePayload,
} from "@/modules/licensing/license-verifier";

export interface Ed25519KeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
}

/**
 * Generates an Ed25519 key pair strictly for the separate Cloud Licensing Service
 * (or isolated unit tests). Never store the private key in the local clinic app.
 */
export function generateLicensingKeyPair(): Ed25519KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

export function signLicensePayload(
  payload: SignedLicensePayload,
  privateKeyPem: string,
): SignedLicenseEnvelope {
  const canonical = canonicalizeLicensePayload(payload);
  const signature = sign(null, Buffer.from(canonical, "utf8"), privateKeyPem).toString("base64");
  return { payload, signature };
}
