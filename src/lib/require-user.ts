import { auth } from "@/auth";
import { AppError } from "@/lib/errors";
import type { AuthenticatedActor } from "@/types/phase1";

/** Call at every server action and route handler boundary before accessing clinic data. */
export async function requireUser(): Promise<AuthenticatedActor> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.clinicId) {
    throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  }
  if (user.status !== "ACTIVE") {
    throw new AppError("Account is not active.", "ACCOUNT_INACTIVE", 403);
  }
  return {
    id: user.id,
    clinicId: user.clinicId,
    role: user.role,
    status: user.status,
    email: user.email ?? "",
    fullName: user.name ?? "",
  };
}
