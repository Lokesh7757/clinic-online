"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { IpdAdmissionRecord } from "@/modules/ipd/types";

export function AdmissionsListClient({ initialStatus }: { initialStatus?: string }) {
  const [admissions, setAdmissions] = useState<IpdAdmissionRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState(initialStatus ?? "ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== "ALL" ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/ipd/admissions${qs}`);
      const json = (await res.json()) as {
        admissions?: IpdAdmissionRecord[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load admissions.");
      setAdmissions(json.admissions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admissions.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="ADMITTED">Admitted</option>
          <option value="UNDER_TREATMENT">Under Treatment</option>
          <option value="READY_FOR_DISCHARGE">Ready for Discharge</option>
          <option value="DISCHARGED">Discharged</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <Link
          href="/ipd/admissions/new"
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Admit Patient
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Admission #</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Ward / Bed</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Open</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">Loading admissions…</td></tr>
            ) : admissions.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No admissions found.</td></tr>
            ) : (
              admissions.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{a.admissionNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{a.patientName ?? a.patientId}</td>
                  <td className="px-4 py-3 text-slate-600">{a.wardName ?? "-"} / {a.bedNumber ?? "-"}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{a.admissionType}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/ipd/admissions/${a.id}`} className="text-xs font-medium text-teal-700 hover:underline">
                      Workspace
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
