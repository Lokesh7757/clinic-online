import type { Metadata } from "next";

export const metadata: Metadata = { title: "Clinic Profile" };

export default function ClinicProfilePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <p className="text-sm font-medium text-teal-700">ADMINISTRATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Clinic Profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          Clinic profile details are stored in SQL Server (`dbo.Clinics`) and updated via{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">PUT /api/clinic</code>.
        </p>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Connect SQL Server Express and run{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">database/sqlserver/001_phase1_schema.sql</code>{" "}
        to load and edit live clinic profile records here.
      </section>
    </div>
  );
}
