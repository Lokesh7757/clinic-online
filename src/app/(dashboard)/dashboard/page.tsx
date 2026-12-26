"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DashboardSummary } from "@/types/phase2";

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/dashboard/summary");
        const json = (await res.json()) as { summary?: DashboardSummary; error?: { message?: string } };
        if (!res.ok) {
          throw new Error(json.error?.message ?? "Dashboard metrics unavailable until SQL Server is connected.");
        }
        if (!cancelled) setSummary(json.summary ?? null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load summary.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = summary
    ? [
        ["Today's OPD visits", String(summary.todayVisits), summary.businessDate],
        ["Waiting", String(summary.waiting), "In queue"],
        ["In Consultation", String(summary.inConsultation), "Active now"],
        ["Completed", String(summary.completed), "Today"],
        ["Today's Collection", `₹${summary.todayCollection.toFixed(2)}`, "Cash & UPI"],
        ["Pending Invoices", String(summary.pendingInvoicesCount), `₹${summary.pendingAmount.toFixed(2)} due`],
        ["Low Stock", String(summary.lowStockCount), "At or below threshold"],
        ["Near Expiry", String(summary.nearExpiryCount), "Within 30 days"],
      ]
    : [
        ["Today's OPD visits", "—", "Live SQL data"],
        ["Waiting", "—", "Queue"],
        ["In Consultation", "—", "Active"],
        ["Completed", "—", "Today"],
        ["Today's Collection", "—", "Cash & UPI"],
        ["Pending Invoices", "—", "Outstanding"],
        ["Low Stock", "—", "Batches"],
        ["Near Expiry", "—", "Next 30 days"],
      ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-700">OVERVIEW</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
            Clinic Dashboard
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href="/opd/new" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
            + Register OPD Visit
          </Link>
          <Link href="/opd/queue" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            View Queue
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {error}
        </div>
      )}

      <section aria-label="Clinic summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([title, value, note]) => (
          <article key={title} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{title}</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{note}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold text-slate-900">Recent Today&apos;s Visits</h2>
        {!summary || summary.recentVisits.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No visits recorded for today yet. No mock records are shown.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {summary.recentVisits.map((v) => (
              <li key={v.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="mr-2 rounded bg-teal-50 px-2 py-0.5 font-mono text-xs font-semibold text-teal-800">
                    #{v.tokenNumber}
                  </span>
                  <span className="font-medium text-slate-900">{v.patientName ?? v.patientId}</span>
                  <span className="ml-2 text-xs text-slate-500">{v.visitStatus}</span>
                </div>
                <Link href={`/consultations/${v.id}`} className="text-xs font-medium text-teal-700 hover:underline">
                  Open consultation
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
