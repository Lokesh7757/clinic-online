"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { formatInrFromPaise } from "@/lib/format";

type ReportType = "dashboard" | "patients" | "opd" | "consultations" | "inventory" | "financial";

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "previous_month", label: "Previous Month" },
  { value: "this_year", label: "This Year" },
];

export function ReportsClient() {
  const [type, setType] = useState<ReportType>("dashboard");
  const [preset, setPreset] = useState("last_30_days");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/reports/${type}?preset=${encodeURIComponent(preset)}`)
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) throw new Error(json?.error?.message ?? "Unable to load report.");
        setData(json);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Unable to load report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, preset]);

  const rows = Array.isArray(data?.rows) ? (data!.rows as Record<string, unknown>[]) : [];
  const exportUrl = `/api/reports/${type}?preset=${encodeURIComponent(preset)}&format=csv`;

  const reportTabs: Array<{ key: ReportType; label: string }> = [
    { key: "dashboard", label: "Overview" },
    { key: "patients", label: "Patients" },
    { key: "opd", label: "OPD & Queue" },
    { key: "consultations", label: "Consultations" },
    { key: "inventory", label: "Inventory" },
    { key: "financial", label: "Financial" },
  ];

  return (
    <div className="space-y-6">
      <div className="print-only mb-4 border-b border-slate-400 pb-2">
        <h2 className="text-lg font-bold text-slate-900">
          Clinic Report — {reportTabs.find((t) => t.key === type)?.label ?? type}
        </h2>
        <p className="text-xs text-slate-600">Period: {PRESETS.find((p) => p.value === preset)?.label ?? preset}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>
          <p className="text-sm text-slate-500">Live operational, clinical, inventory, and financial reports from SQL Server.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range preset"
            value={preset}
            onChange={(e) => {
              setLoading(true);
              setError(null);
              setPreset(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer size={16} aria-hidden="true" /> Print A4
          </button>
          <a
            href={exportUrl}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            <Download size={16} aria-hidden="true" /> Export CSV
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 print:hidden">
        {reportTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setLoading(true);
              setError(null);
              setType(t.key);
            }}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              type === t.key ? "bg-teal-700 text-white" : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading report…</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>}

      {!loading && !error && data && type === "dashboard" && (
        <div className="grid gap-4 md:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Total Patients</p><p className="mt-1 text-2xl font-semibold">{String(data.totalPatients ?? 0)}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Visits</p><p className="mt-1 text-2xl font-semibold">{String(data.totalVisits ?? 0)}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Received Revenue</p><p className="mt-1 text-2xl font-semibold">{formatInrFromPaise(Number(data.receivedRevenuePaise ?? 0))}</p></div>
          <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Outstanding</p><p className="mt-1 text-2xl font-semibold">{formatInrFromPaise(Number(data.outstandingPaise ?? 0))}</p></div>
        </div>
      )}

      {!loading && !error && data && type !== "dashboard" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                {rows.length > 0 ? Object.keys(rows[0]!).map((k) => (
                  <th key={k} className="px-4 py-3 font-medium">{k}</th>
                )) : <th className="px-4 py-3 font-medium">Result</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr><td className="px-4 py-6 text-center text-slate-500">No records found for this date range.</td></tr>
              ) : rows.map((row, i) => (
                <tr key={i}>
                  {Object.keys(rows[0]!).map((k) => (
                    <td key={k} className="px-4 py-3 text-slate-700">
                      {k.toLowerCase().includes("paise") ? formatInrFromPaise(Number(row[k] ?? 0)) : String(row[k] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
