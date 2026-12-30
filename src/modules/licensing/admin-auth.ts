import crypto from "node:crypto";
import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";

export const ADMIN_SESSION_COOKIE = "clinic_admin_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export interface AdminSessionPayload {
  adminId: string;
  email: string;
  name: string;
  role: "SUPER_ADMIN" | "SUPPORT_ADMIN";
  exp: number;
}

function getSessionSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new AppError("Admin session secret is not securely configured.", "SERVER_MISCONFIGURED", 500);
  }
  return secret;
}

export function createAdminSessionToken(payload: Omit<AdminSessionPayload, "exp">): string {
  const full: AdminSessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body, "utf8")
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): AdminSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getSessionSecret())
      .update(body, "utf8")
      .digest("base64url");

    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AdminSessionPayload;
    if (!decoded.adminId || !decoded.email || typeof decoded.exp !== "number") return null;
    if (decoded.exp <= Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function getSuperAdminSession(): Promise<AdminSessionPayload | null> {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}

export async function requireSuperAdmin(): Promise<AdminSessionPayload> {
  const session = await getSuperAdminSession();
  if (!session) {
    throw new AppError("Super Admin authentication required.", "ADMIN_UNAUTHENTICATED", 401);
  }
  return session;
}

export async function setAdminSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_SESSION_COOKIE);
}
