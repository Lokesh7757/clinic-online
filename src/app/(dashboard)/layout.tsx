import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { getAuthorizedUserContext } from "@/lib/require-user";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  let authorized;
  try {
    authorized = await getAuthorizedUserContext(session.user.id, {
      email: session.user.email,
      name: session.user.name,
    });
  } catch {
    redirect("/login");
  }

  return (
    <DashboardShell
      name={authorized.name ?? session.user.name ?? "Doctor"}
      role={authorized.roles[0] ?? session.user.role}
      roles={authorized.roles}
      permissions={authorized.permissions}
      active={authorized.active}
    >
      {children}
    </DashboardShell>
  );
}
