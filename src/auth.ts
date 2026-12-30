
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import sql from "mssql/msnodesqlv8";
import { connectSQLServer } from "@/lib/sqlserver";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string()
    .min(1)
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
    ),
});

type UserRow = {
  UserId: string;
  Name: string;
  Email: string;
  PasswordHash: string;
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,

  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 8,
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

        const pool = await connectSQLServer();

        const result = await pool
          .request()
          .input(
            "email",
            sql.NVarChar(254),
            parsed.data.email.trim().toLowerCase(),
          )
          .query<UserRow>(`
            SELECT TOP (1)
              CAST(UserId AS VARCHAR(20)) AS UserId,
              Name,
              Email,
              PasswordHash
            FROM dbo.Users
            WHERE Email = @email
              AND Active = 1;
          `);

        const user = result.recordset[0];

        if (
          !user?.PasswordHash ||
          !(await compare(parsed.data.password, user.PasswordHash))
        ) {
          return null;
        }

        return {
          id: user.UserId,
          email: user.Email,
          name: user.Name,
        };
      },
    }),
  ],

  callbacks: {
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }

      return session;
    },
  },
});
