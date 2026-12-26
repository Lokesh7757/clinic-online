import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return (
    <DashboardShell name={session.user.name ?? "Doctor"} role={session.user.role}>
      {children}
    </DashboardShell>
  );
}
