"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { VisitRecord, VisitStatus } from "@/types/phase2";

export function OpdQueueBoard() {
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = statusFilter ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/opd/visits${sp}`);
      const json = (await res.json()) as { visits?: VisitRecord[]; error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load queue.");
      setVisits(json.visits ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load queue.");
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

  async function changeStatus(visitId: string, visitStatus: VisitStatus) {
    let cancellationReason: string | undefined;
    if (visitStatus === "CANCELLED") {
      const reason = window.prompt("Enter cancellation reason (minimum 3 characters):");
      if (!reason || reason.trim().length < 3) return;
      cancellationReason = reason.trim();
    }
    const res = await fetch(`/api/opd/visits/${visitId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitStatus, cancellationReason }),
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Status update failed.");
      return;
    }
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">All statuses</option>
            <option value="WAITING">Waiting</option>
            <option value="IN_CONSULTATION">In Consultation</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-50">
            Refresh
          </button>
        </div>
        <Link href="/opd/new" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          + New Visit
        </Link>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Token</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Loading queue…</td></tr>
            ) : visits.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No visits in today&apos;s queue.</td></tr>
            ) : (
              visits.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-semibold text-teal-800">#{v.tokenNumber}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{v.patientName ?? v.patientId}</p>
                    <p className="text-xs text-slate-500">{v.patientNumber ?? ""}{v.chiefComplaint ? ` · ${v.chiefComplaint}` : ""}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{v.visitType.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {v.visitStatus.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="space-x-2 px-4 py-3 text-right">
                    <Link href={`/consultations/${v.id}`} className="text-xs font-medium text-teal-700 hover:underline">Consult</Link>
                    {v.visitStatus === "WAITING" && (
                      <button type="button" onClick={() => void changeStatus(v.id, "IN_CONSULTATION")} className="text-xs font-medium text-blue-700 hover:underline">Call In</button>
                    )}
                    {v.visitStatus !== "COMPLETED" && v.visitStatus !== "CANCELLED" && (
                      <button type="button" onClick={() => void changeStatus(v.id, "CANCELLED")} className="text-xs font-medium text-red-700 hover:underline">Cancel</button>
                    )}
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
