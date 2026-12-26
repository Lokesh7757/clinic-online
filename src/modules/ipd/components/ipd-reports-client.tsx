"use client";

import { useEffect, useState } from "react";

interface IpdReportsPayload {
  bedOccupancy: {
    total: number;
    available: number;
    occupied: number;
    maintenance: number;
  };
  stayDurations: Array<{
    admissionId: string;
    admissionNumber: string;
    patientName: string;
    status: string;
    stayDays: number;
  }>;
  revenueTotal: number;
}

export function IpdReportsClient() {
  const [data, setData] = useState<IpdReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/ipd/reports")
      .then(async (res) => {
        const json = (await res.json()) as IpdReportsPayload & { error?: { message?: string } };
        if (!res.ok) throw new Error(json.error?.message ?? "Failed to load IPD reports.");
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load IPD reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading reports…</div>;
  if (error || !data) return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error ?? "Unable to load reports."}</div>;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Beds</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{data.bedOccupancy.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Available</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">{data.bedOccupancy.available}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Occupied</p>
          <p className="mt-1 text-xl font-bold text-rose-700">{data.bedOccupancy.occupied}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Scoped IPD Revenue</p>
          <p className="mt-1 text-xl font-bold text-slate-900">₹{data.revenueTotal.toFixed(2)}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Admission #</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Stay (Days)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.stayDurations.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No admissions found.</td></tr>
            ) : (
              data.stayDurations.map((s) => (
                <tr key={s.admissionId}>
                  <td className="px-4 py-3 font-mono text-xs">{s.admissionNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{s.patientName}</td>
                  <td className="px-4 py-3 text-xs">{s.status}</td>
                  <td className="px-4 py-3 text-right font-semibold">{s.stayDays}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
