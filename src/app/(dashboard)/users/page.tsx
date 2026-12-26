import type { Metadata } from "next";

export const metadata: Metadata = { title: "User Management" };

export default function UsersPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <p className="text-sm font-medium text-teal-700">ADMINISTRATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">User Management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage doctors, clinic admins, and staff accounts via{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET/POST /api/users</code>.
        </p>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Only <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">CLINIC_ADMIN</code> accounts
        can create or manage staff accounts. Live user listings appear once SQL Server Express is
        connected.
      </section>
    </div>
  );
}
