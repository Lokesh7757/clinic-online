import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <p className="text-sm font-medium text-teal-700">REPORTS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Clinic Operational Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Daily collection, OPD visit counts, low-stock alerts, and near-expiry inventory are
          computed directly from SQL Server via{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET /api/dashboard/summary</code>.
        </p>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Live reports reflect only authenticated clinic records scoped by doctor-ownership policy.
      </section>
    </div>
  );
}
