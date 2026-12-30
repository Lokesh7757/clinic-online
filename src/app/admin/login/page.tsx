import { redirect } from "next/navigation";
import { Shield } from "lucide-react";
import { getSuperAdminSession } from "@/modules/licensing/admin-auth";
import { AdminLoginForm } from "@/modules/licensing/components/admin-login-form";

export default async function AdminLoginPage() {
  const session = await getSuperAdminSession();
  if (session) {
    redirect("/admin/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Clinic Desk Licensing
            </h1>
            <p className="text-xs text-slate-500">Super Admin Portal</p>
          </div>
        </div>

        <p className="mb-6 text-sm text-slate-600">
          Sign in with your administrator credentials to manage clinic accounts,
          subscriptions, and activation keys.
        </p>

        <AdminLoginForm />

        <p className="mt-6 text-center text-xs text-slate-400">
          No patient medical data is stored or accessed in this portal.
        </p>
      </div>
    </main>
  );
}
