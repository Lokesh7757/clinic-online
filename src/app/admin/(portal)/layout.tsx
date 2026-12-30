import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSuperAdminSession } from "@/modules/licensing/admin-auth";
import { AdminShell } from "@/modules/licensing/components/admin-shell";

export default async function AdminPortalLayout({ children }: { children: ReactNode }) {
  const session = await getSuperAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  return (
    <AdminShell adminName={session.name} adminEmail={session.email}>
      {children}
    </AdminShell>
  );
}
