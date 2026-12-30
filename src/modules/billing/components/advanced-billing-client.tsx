"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Download, RefreshCw, Search, Wallet, X } from "lucide-react";

type TabKey = "cash-closing" | "ledger" | "reports";

interface CashClosingPreview {
  date: string;
  cashCollectedPaise: number;
  upiCollectedPaise: number;
  cardCollectedPaise: number;
  bankCollectedPaise: number;
  otherCollectedPaise: number;
  cashRefundsPaise: number;
  cashExpensesPaise: number;
  closingRecord: {
    closingId: string;
    openingCashPaise: number;
    expectedCashPaise: number;
    actualCashPaise: number;
    variancePaise: number;
    varianceReason: string | null;
    notes: string | null;
    closedByName: string | null;
    closedAt: string;
  } | null;
}

interface LedgerRow {
  patientId: string;
  patientNumber: string;
  patientName: string;
  phone: string | null;
  totalBilledPaise: number;
  totalPaidPaise: number;
  totalRefundedPaise: number;
  pendingBalancePaise: number;
}

const formatInr = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100);

const toPaise = (rupees: string) => {
  const num = Number.parseFloat(rupees);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
};

export function AdvancedBillingClient() {
  const today = new Date().toISOString().slice(0, 10);
  const [activeTab, setActiveTab] = useState<TabKey>("cash-closing");
  const [date, setDate] = useState(today);
  const [reportFrom, setReportFrom] = useState(today);
  const [reportTo, setReportTo] = useState(today);
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [preview, setPreview] = useState<CashClosingPreview | null>(null);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  // Cash closing form
  const [openingRupees, setOpeningRupees] = useState("0");
  const [actualRupees, setActualRupees] = useState("0");
  const [varianceReason, setVarianceReason] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [submittingClose, setSubmittingClose] = useState(false);

  // Cash expense form
  const [expCategory, setExpCategory] = useState("Clinic Supplies");
  const [expDesc, setExpDesc] = useState("");
  const [expRupees, setExpRupees] = useState("");
  const [submittingExp, setSubmittingExp] = useState(false);

  const reload = useCallback(() => setRefreshTick((t) => t + 1), []);

  useEffect(() => {
    let active = true;
    const lp = new URLSearchParams();
    if (ledgerSearch.trim()) lp.set("search", ledgerSearch.trim());

    Promise.all([
      fetch(`/api/billing/cash-closing?date=${encodeURIComponent(date)}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load cash closing data.");
        return d;
      }),
      fetch(`/api/billing/ledger?${lp.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load patient ledger.");
        return d;
      }),
    ])
      .then(([cc, led]) => {
        if (!active) return;
        setPreview(cc);
        setLedger(led.ledger ?? []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load advanced billing data.");
      });

    return () => {
      active = false;
    };
  }, [date, ledgerSearch, refreshTick]);

  const expectedCashPaise = preview
    ? toPaise(openingRupees) +
      preview.cashCollectedPaise -
      preview.cashRefundsPaise -
      preview.cashExpensesPaise
    : 0;
  const variancePaise = toPaise(actualRupees) - expectedCashPaise;

  async function handleRecordExpense(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingExp(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expenseDate: date,
          category: expCategory,
          description: expDesc,
          amountPaise: toPaise(expRupees),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to record cash expense.");
      setExpDesc("");
      setExpRupees("");
      setNotice("Cash expense recorded.");
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to record expense.");
    } finally {
      setSubmittingExp(false);
    }
  }

  async function handleCloseDay(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingClose(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/cash-closing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          closingDate: date,
          openingCashPaise: toPaise(openingRupees),
          actualCashPaise: toPaise(actualRupees),
          varianceReason: varianceReason || null,
          notes: closingNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to close daily cash.");
      setNotice(`Daily cash closing submitted for ${date}.`);
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit cash closing.");
    } finally {
      setSubmittingClose(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/billing" className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Billing
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Advanced Billing & Daily Cash Closing
          </h1>
          <p className="text-sm text-slate-500">
            Reconcile daily cash, track petty cash expenses, review patient dues, and export financial reports.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}><X className="h-4 w-4" /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="flex gap-1 border-b border-slate-200">
        {[
          { key: "cash-closing" as TabKey, label: "Daily Cash Closing" },
          { key: "ledger" as TabKey, label: "Patient Outstanding Ledger" },
          { key: "reports" as TabKey, label: "Financial Reports & CSV" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium ${
              activeTab === tab.key
                ? "border-teal-700 text-teal-800"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "cash-closing" && preview && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-700">Closing Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { label: "Cash Collected", value: preview.cashCollectedPaise },
              { label: "UPI Collected", value: preview.upiCollectedPaise },
              { label: "Card Collected", value: preview.cardCollectedPaise },
              { label: "Bank Transfer", value: preview.bankCollectedPaise },
              { label: "Cash Refunds / Exp.", value: preview.cashRefundsPaise + preview.cashExpensesPaise },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatInr(k.value)}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Wallet className="h-4 w-4 text-teal-700" />
                {preview.closingRecord ? "Day Closed" : "Close Daily Cash Drawer"}
              </h2>
              {preview.closingRecord ? (
                <div className="mt-3 space-y-2 text-sm text-slate-700">
                  <div>Opening Cash: <strong className="tabular-nums">{formatInr(preview.closingRecord.openingCashPaise)}</strong></div>
                  <div>Expected Cash: <strong className="tabular-nums">{formatInr(preview.closingRecord.expectedCashPaise)}</strong></div>
                  <div>Actual Cash: <strong className="tabular-nums">{formatInr(preview.closingRecord.actualCashPaise)}</strong></div>
                  <div>Variance: <strong className={`tabular-nums ${preview.closingRecord.variancePaise < 0 ? "text-red-700" : "text-emerald-700"}`}>{formatInr(preview.closingRecord.variancePaise)}</strong></div>
                  {preview.closingRecord.varianceReason && (
                    <div className="text-xs text-slate-500">Reason: {preview.closingRecord.varianceReason}</div>
                  )}
                  <div className="text-xs text-slate-400">
                    Closed by {preview.closingRecord.closedByName ?? "Staff"} on {new Date(preview.closingRecord.closedAt).toLocaleString("en-IN")}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCloseDay} className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700">Opening Cash (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={openingRupees}
                        onChange={(e) => setOpeningRupees(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-700">Actual Cash Counted (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={actualRupees}
                        onChange={(e) => setActualRupees(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs tabular-nums text-slate-700">
                    Expected: <strong>{formatInr(expectedCashPaise)}</strong> · Variance: <strong className={variancePaise < 0 ? "text-red-700" : "text-emerald-700"}>{formatInr(variancePaise)}</strong>
                  </div>
                  {variancePaise !== 0 && (
                    <div>
                      <label className="text-xs font-medium text-slate-700">Variance Reason *</label>
                      <input
                        required
                        value={varianceReason}
                        onChange={(e) => setVarianceReason(e.target.value)}
                        placeholder="Explain shortage or excess..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-medium text-slate-700">Notes</label>
                    <input
                      value={closingNotes}
                      onChange={(e) => setClosingNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingClose}
                    className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    {submittingClose ? "Closing..." : "Submit Daily Cash Closing"}
                  </button>
                </form>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">Record Cash Expense</h2>
              <form onSubmit={handleRecordExpense} className="mt-3 space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Category</label>
                  <input
                    required
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Description *</label>
                  <input
                    required
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="e.g. Tea, stationery, courier"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Amount (INR) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={expRupees}
                    onChange={(e) => setExpRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingExp}
                  className="rounded-lg border border-teal-700 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-60"
                >
                  {submittingExp ? "Saving..." : "Add Cash Expense"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {activeTab === "ledger" && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              placeholder="Search patient name, ID, or phone..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Patient</th>
                  <th className="px-3 py-2.5 text-right">Total Billed</th>
                  <th className="px-3 py-2.5 text-right">Total Paid</th>
                  <th className="px-3 py-2.5 text-right">Refunded</th>
                  <th className="px-3 py-2.5 text-right">Pending Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">No patient billing balances found.</td></tr>
                ) : (
                  ledger.map((row) => (
                    <tr key={row.patientId} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{row.patientName}</div>
                        <div className="text-xs text-slate-500">{row.patientNumber} {row.phone ? `· ${row.phone}` : ""}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatInr(row.totalBilledPaise)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{formatInr(row.totalPaidPaise)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{formatInr(row.totalRefundedPaise)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-amber-700">{formatInr(row.pendingBalancePaise)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "reports" && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs font-medium text-slate-700">From Date</label>
              <input type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">To Date</label>
              <input type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { type: "daily", label: "Daily Collections CSV" },
              { type: "methods", label: "Payment Method Summary CSV" },
              { type: "dues", label: "Outstanding Dues CSV" },
              { type: "refunds", label: "Refunds Report CSV" },
            ].map((r) => (
              <a
                key={r.type}
                href={`/api/billing/reports/${r.type}?from=${encodeURIComponent(reportFrom)}&to=${encodeURIComponent(reportTo)}&format=csv`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-teal-700" />
                {r.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
