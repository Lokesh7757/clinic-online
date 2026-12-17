import { auth } from "@/auth";
import { AppError } from "@/lib/errors";

/** Call at every server action and route handler boundary before accessing clinic data. */
export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new AppError("Authentication required.", "UNAUTHENTICATED", 401);
  return session.user;
}
