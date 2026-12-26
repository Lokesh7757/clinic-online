import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyPassword } from "@/lib/auth/password";
import { getEnv } from "@/lib/env";
import { loginRateLimiter } from "@/lib/security/rate-limit";
import { loginSchema } from "@/lib/validation/phase1";
import { getServiceDeps } from "@/server/container";
import type { UserRole, UserStatus } from "@/types/phase1";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Secure-clinic.session-token"
          : "clinic.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;

        const email = parsed.data.email.toLowerCase();
        const rateCheck = loginRateLimiter.check(`login:${email}`);
        if (!rateCheck.allowed) return null;

        const deps = getServiceDeps();
        const user = await deps.authRepo.findUserByEmail(email);

        if (!user) {
          loginRateLimiter.consume(`login:${email}`);
          await deps.auditRepo
            .write({
              clinicId: null,
              userId: null,
              action: "LOGIN_FAILED",
              entityType: "User",
              description: "Failed login attempt for unknown email.",
            })
            .catch(() => {});
          return null;
        }

        if (user.status !== "ACTIVE") {
          await deps.auditRepo
            .write({
              clinicId: user.clinicId,
              userId: user.id,
              action: "LOGIN_BLOCKED",
              entityType: "User",
              entityId: user.id,
              description: `Login blocked because account status is ${user.status}.`,
            })
            .catch(() => {});
          return null;
        }

        if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
          return null;
        }

        const passwordValid = await verifyPassword(parsed.data.password, user.passwordHash);
        if (!passwordValid) {
          loginRateLimiter.consume(`login:${email}`);
          const willLock = user.failedAttempts + 1 >= MAX_FAILED_ATTEMPTS;
          const lockUntil = willLock ? new Date(Date.now() + LOCK_DURATION_MS) : null;
          await deps.authRepo.recordFailedLogin(user.id, lockUntil).catch(() => {});
          await deps.auditRepo
            .write({
              clinicId: user.clinicId,
              userId: user.id,
              action: "LOGIN_FAILED",
              entityType: "User",
              entityId: user.id,
              description: willLock ? "Invalid password; account temporarily locked." : "Invalid password attempt.",
            })
            .catch(() => {});
          return null;
        }

        loginRateLimiter.reset(`login:${email}`);
        await deps.authRepo.recordSuccessfulLogin(user.id).catch(() => {});
        await deps.auditRepo
          .write({
            clinicId: user.clinicId,
            userId: user.id,
            action: "LOGIN",
            entityType: "User",
            entityId: user.id,
            description: "User signed in.",
          })
          .catch(() => {});

        return {
          id: user.id,
          clinicId: user.clinicId,
          role: user.role,
          status: user.status,
          email: user.email,
          name: user.fullName,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.clinicId = user.clinicId;
        token.role = user.role;
        token.status = user.status;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.clinicId = typeof token.clinicId === "string" ? token.clinicId : "";
        session.user.role = (typeof token.role === "string" ? token.role : "DOCTOR") as UserRole;
        session.user.status = (typeof token.status === "string" ? token.status : "PENDING") as UserStatus;
      }
      return session;
    },
  },
  secret: process.env.AUTH_SECRET ?? getEnv().AUTH_SECRET,
});
