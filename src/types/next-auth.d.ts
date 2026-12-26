import "next-auth";
import type { DefaultSession } from "next-auth";
import type { UserRole, UserStatus } from "@/types/phase1";

declare module "next-auth" {
  interface User {
    id: string;
    clinicId: string;
    role: UserRole;
    status: UserStatus;
  }

  interface Session {
    user: {
      id: string;
      clinicId: string;
      role: UserRole;
      status: UserStatus;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    clinicId?: string;
    role?: UserRole;
    status?: UserStatus;
  }
}
