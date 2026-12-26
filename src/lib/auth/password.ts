import { compare, hash } from "bcryptjs";

const BCRYPT_ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  if (Buffer.byteLength(plain, "utf8") > 72) {
    throw new Error("Password must not exceed 72 UTF-8 bytes.");
  }
  return hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, passwordHash: string): Promise<boolean> {
  if (!plain || !passwordHash || Buffer.byteLength(plain, "utf8") > 72) {
    return false;
  }
  return compare(plain, passwordHash);
}
