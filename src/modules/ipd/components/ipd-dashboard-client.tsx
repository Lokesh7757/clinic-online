"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { IpdDashboardSummary } from "@/modules/ipd/types";

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function IpdDashboardClient() {
  const [summary, setSummary] = useState<IpdDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ipd/dashboard");
      const json = (await res.json()) as {
        summary?: IpdDashboardSummary;
        error?: { message?: string };
      };
      if (!res.ok || !json.summary) {
        throw new Error(json.error?.message ?? "Failed to load IPD dashboard.");
      }
      setSummary(json.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load IPD dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const cards = summary
    ? [
        ["Current Admissions", String(summary.currentAdmissions), "/ipd/admissions"],
        ["Available Beds", String(summary.availableBeds), "/ipd/beds"],
        ["Occupied Beds", String(summary.occupiedBeds), "/ipd/beds"],
        ["Admissions Today", String(summary.admissionsToday), "/ipd/admissions"],
        ["Discharges Today", String(summary.dischargesToday), "/ipd/discharges"],
        ["Pending Discharges", String(summary.pendingDischarges), "/ipd/discharges"],
        ["Scheduled Doses Today", String(summary.scheduledDosesToday), "/ipd/administrations"],
        ["Missed Doses Today", String(summary.missedDosesToday), "/ipd/administrations"],
        ["IPD Outstanding", formatInr(summary.outstandingBalance), "/ipd/billing"],
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Link
          href="/ipd/admissions/new"
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Admit Patient
        </Link>
        <Link href="/ipd/admissions" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Admissions
        </Link>
        <Link href="/ipd/wards" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Wards
        </Link>
        <Link href="/ipd/beds" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Beds
        </Link>
        <Link href="/ipd/reports" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Reports
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(([label, value, href]) => (
            <Link
              key={label}
              href={href}
              className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-teal-400"
            >
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
