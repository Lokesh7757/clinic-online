"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, PlayCircle, RefreshCw, UserPlus, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CLINIC_TIMEZONE } from "@/modules/patients/schemas";
import type { OpdVisitRecord, VisitStatus } from "@/modules/opd/sql-service";

function getTodayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatTimeIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STATUS_BADGE: Record<VisitStatus, string> = {
  WAITING: "bg-amber-50 text-amber-800",
  IN_CONSULTATION: "bg-teal-50 text-teal-800",
  COMPLETED: "bg-emerald-50 text-emerald-800",
  CANCELLED: "bg-slate-100 text-slate-600",
};

const STATUS_LABEL: Record<VisitStatus, string> = {
  WAITING: "Waiting",
  IN_CONSULTATION: "In Consultation",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export function OpdQueueClient() {
  const [date, setDate] = useState(getTodayIst);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [items, setItems] = useState<OpdVisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ date });
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/opd/visits?${params.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not load OPD queue.");
        return;
      }
      setItems(Array.isArray(json?.items) ? (json.items as OpdVisitRecord[]) : []);
    } catch {
      setError("Network error while loading OPD queue.");
    } finally {
      setLoading(false);
    }
  }, [date, statusFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ date });
    if (statusFilter) params.set("status", statusFilter);

    fetch(`/api/opd/visits?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Could not load OPD queue.");
          return;
        }
        setError(null);
        setItems(Array.isArray(json?.items) ? (json.items as OpdVisitRecord[]) : []);
      })
      .catch(() => {
        if (active) setError("Network error while loading OPD queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [date, statusFilter]);

  async function changeStatus(visit: OpdVisitRecord, nextStatus: VisitStatus) {
    setUpdatingId(visit.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/opd/visits/${visit.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not update visit status.");
        return;
      }
      setNotice(`Token #${visit.tokenNumber} (${visit.patientName}) marked ${STATUS_LABEL[nextStatus]}.`);
      await loadQueue();
    } catch {
      setError("Network error while updating visit status.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-700">OPD WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">OPD &amp; Tokens</h1>
          <p className="mt-2 text-slate-500">
            Daily outpatient queue linked directly to permanent patient records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => void loadQueue()} disabled={loading}>
            <RefreshCw size={15} />
            Refresh Queue
          </Button>
          <Link
            href="/patients"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800"
          >
            <UserPlus size={15} />
            Select / Register Patient
          </Link>
        </div>
      </div>

      {notice && (
        <div role="status" className="mt-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="opd-date" className="text-xs font-medium text-slate-600">
              Queue date:
            </label>
            <input
              id="opd-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {[
              { value: "", label: "All" },
              { value: "WAITING", label: "Waiting" },
              { value: "IN_CONSULTATION", label: "In Consultation" },
              { value: "COMPLETED", label: "Completed" },
              { value: "CANCELLED", label: "Cancelled" },
            ].map((tab) => (
              <button
                key={tab.value || "all"}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === tab.value
                    ? "bg-white text-teal-800 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-base font-medium text-slate-900">No OPD visits for {date}</p>
            <p className="mt-1 text-sm text-slate-500">
              Open a patient profile and click <span className="font-medium">New OPD Visit</span> to allocate a token.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((visit) => (
              <article
                key={visit.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                    <span className="text-[10px] font-medium uppercase">Token</span>
                    <span className="text-lg font-bold leading-none">#{visit.tokenNumber}</span>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/patients/${visit.patientId}`}
                        className="font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                      >
                        {visit.patientName}
                      </Link>
                      <span className="font-mono text-xs text-slate-500">{visit.patientNumber}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[visit.status]}`}>
                        {STATUS_LABEL[visit.status]}
                      </span>
                      {visit.patientAllergies && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                          <AlertTriangle size={11} />
                          Allergy
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Arrived {formatTimeIst(visit.visitAt)}
                      {visit.patientPhone ? ` · ${visit.patientPhone}` : ""}
                      {visit.reason ? ` · ${visit.reason}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/consultation?visitId=${visit.id}`}
                    className="inline-flex h-8 items-center rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-medium text-teal-800 hover:bg-teal-100"
                  >
                    Consult
                  </Link>
                  {visit.status === "WAITING" && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={updatingId === visit.id}
                      onClick={() => void changeStatus(visit, "IN_CONSULTATION")}
                    >
                      <PlayCircle size={14} />
                      Start
                    </Button>
                  )}
                  {(visit.status === "WAITING" || visit.status === "IN_CONSULTATION") && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={updatingId === visit.id}
                        onClick={() => void changeStatus(visit, "COMPLETED")}
                      >
                        <CheckCircle2 size={14} />
                        Complete
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={updatingId === visit.id}
                        onClick={() => void changeStatus(visit, "CANCELLED")}
                      >
                        <XCircle size={14} />
                        Cancel
                      </Button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
