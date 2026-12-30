import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import sql from "mssql/msnodesqlv8";
import { getEnv } from "@/lib/env";
import { loginRateLimiter } from "@/lib/security/rate-limit";
import { connectSQLServer } from "@/lib/sqlserver";
import type { UserRole, UserStatus } from "@/types/phase1";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z
    .string()
    .min(1)
    .refine((password) => Buffer.byteLength(password, "utf8") <= 72),
});

type UserRow = {
  UserId: string;
  Name: string;
  Email: string;
  PasswordHash: string;
  IsPrimaryDoctor?: boolean;
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 8,
  },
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
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: {
          label: "Email",
          type: "email",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) {
          return null;
        }

        const email = parsed.data.email.trim().toLowerCase();
        const rateCheck = loginRateLimiter.check(`login:${email}`);
        if (!rateCheck.allowed) {
          return null;
        }

        const pool = await connectSQLServer();

        const result = await pool
          .request()
          .input("email", sql.NVarChar(254), email)
          .query<UserRow>(`
            SELECT TOP (1)
              CAST(UserId AS VARCHAR(20)) AS UserId,
              Name,
              Email,
              PasswordHash,
              IsPrimaryDoctor
            FROM dbo.Users
            WHERE Email = @email
              AND Active = 1;
          `);

        const user = result.recordset[0];

        if (
          !user?.PasswordHash ||
          !(await compare(parsed.data.password, user.PasswordHash))
        ) {
          loginRateLimiter.consume(`login:${email}`);
          return null;
        }

        loginRateLimiter.reset(`login:${email}`);

        return {
          id: user.UserId,
          clinicId: "local-clinic",
          role: (user.IsPrimaryDoctor ? "DOCTOR" : "RECEPTIONIST") as UserRole,
          status: "ACTIVE" as UserStatus,
          email: user.Email,
          name: user.Name,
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
        session.user.clinicId = typeof token.clinicId === "string" ? token.clinicId : "local-clinic";
        session.user.role = (typeof token.role === "string" ? token.role : "DOCTOR") as UserRole;
        session.user.status = (typeof token.status === "string" ? token.status : "ACTIVE") as UserStatus;
      }
      return session;
    },
  },
  secret: process.env.AUTH_SECRET ?? getEnv().AUTH_SECRET,
});
