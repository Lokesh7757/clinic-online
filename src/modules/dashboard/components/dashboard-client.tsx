"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardList, UserPlus } from "lucide-react";
import { CLINIC_TIMEZONE } from "@/modules/patients/schemas";
import type { OpdVisitRecord } from "@/modules/opd/sql-service";

type DashboardSummary = {
  date: string;
  totalActivePatients: number;
  newPatientsToday: number;
  todaysVisits: number;
  waitingCount: number;
  inConsultationCount: number;
  completedCount: number;
  todaysQueue: OpdVisitRecord[];
};

function formatTimeIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DashboardClient() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/dashboard/summary", { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Could not load clinic summary.");
          return;
        }
        setSummary(json as DashboardSummary);
      } catch {
        if (active) setError("Network error while loading dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    { label: "Active Patients", value: summary?.totalActivePatients ?? "—", href: "/patients", note: "Total active records" },
    { label: "New Patients Today", value: summary?.newPatientsToday ?? "—", href: "/patients", note: "Registered today (IST)" },
    { label: "Today's OPD Visits", value: summary?.todaysVisits ?? "—", href: "/opd", note: "Allocated tokens" },
    { label: "Waiting", value: summary?.waitingCount ?? "—", href: "/opd", note: "Ready for consultation" },
    { label: "In Consultation", value: summary?.inConsultationCount ?? "—", href: "/opd", note: "Currently active" },
    { label: "Completed Today", value: summary?.completedCount ?? "—", href: "/opd", note: "Finished visits" },
    { label: "Pending Invoices", value: "—", href: "/billing", note: "Requires Migration 004" },
    { label: "Low Stock", value: "—", href: "/inventory", note: "Requires Migration 004" },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-700">OVERVIEW</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">Clinic Desk</h1>
          <p className="mt-2 text-slate-500">
            Live SQL Server metrics for {summary?.date ?? "today (Asia/Kolkata)"}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/patients"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800"
          >
            <UserPlus size={15} />
            Register / Find Patient
          </Link>
          <Link
            href="/opd"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ClipboardList size={15} />
            Open Today&apos;s Queue
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <section aria-label="Clinic summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-teal-300"
          >
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className="mt-3 text-3xl font-semibold text-slate-900">
              {loading && card.value === "—" && !card.note.includes("Migration") ? "…" : card.value}
            </p>
            <p className="mt-2 text-sm text-slate-400">{card.note}</p>
          </Link>
        ))}
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900">Today&apos;s OPD Queue</h2>
          <Link href="/opd" className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
            View full queue
            <ArrowRight size={14} />
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 space-y-2">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : !summary || summary.todaysQueue.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No OPD visits recorded today yet. Open any patient profile to allocate today&apos;s first token.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {summary.todaysQueue.map((visit) => (
              <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 font-mono text-xs font-semibold text-teal-800">
                    #{visit.tokenNumber}
                  </span>
                  <Link href={`/patients/${visit.patientId}`} className="font-medium text-slate-900 hover:text-teal-700 hover:underline">
                    {visit.patientName}
                  </Link>
                  <span className="font-mono text-xs text-slate-400">{visit.patientNumber}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>{formatTimeIst(visit.visitAt)}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                    {visit.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
