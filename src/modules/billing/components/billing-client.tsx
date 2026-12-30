"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Ban,
  CreditCard,
  IndianRupee,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Trash2,
  X,
} from "lucide-react";

type InvoiceStatus = "UNPAID" | "PARTIAL" | "PAID" | "VOIDED";
type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "OTHER";

interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  visitId: string;
  visitTokenNumber: number;
  visitDateKey: string;
  totalPaise: number;
  paidPaise: number;
  balancePaise: number;
  status: InvoiceStatus;
  voidedAt: string | null;
  createdAt: string;
  itemCount: number;
}

interface InvoiceDetail extends InvoiceSummary {
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  payments: Array<{
    id: string;
    amountPaise: number;
    method: PaymentMethod;
    reference: string | null;
    receivedByName: string | null;
    paidAt: string;
  }>;
}

interface BillingStats {
  totalInvoicedPaise: number;
  totalCollectedPaise: number;
  pendingBalancePaise: number;
  invoiceCount: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  voidedCount: number;
}

interface BillableVisit {
  visitId: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  patientPhone: string | null;
  visitDateKey: string;
  tokenNumber: number;
  status: string;
  reason: string | null;
}

interface DraftItem {
  description: string;
  quantity: string;
  unitPriceRupees: string;
}

const PRESETS: Array<{ label: string; description: string; rupees: string }> = [
  { label: "Consultation", description: "OPD Consultation Fee", rupees: "500" },
  { label: "Follow-up", description: "Follow-up Consultation", rupees: "300" },
  { label: "Injection", description: "Injection / Administration", rupees: "150" },
  { label: "Dressing", description: "Wound Dressing", rupees: "200" },
  { label: "ECG", description: "ECG Test", rupees: "400" },
];

const STATUS_STYLES: Record<InvoiceStatus, string> = {
  PAID: "bg-emerald-100 text-emerald-800",
  PARTIAL: "bg-amber-100 text-amber-800",
  UNPAID: "bg-rose-100 text-rose-800",
  VOIDED: "bg-slate-200 text-slate-600 line-through",
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  OTHER: "Other",
};

function formatInr(paise: number): string {
  const val = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function toPaise(rupeesStr: string): number {
  const n = Number(rupeesStr);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

export function BillingClient() {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [summary, setSummary] = useState<BillingStats>({
    totalInvoicedPaise: 0,
    totalCollectedPaise: 0,
    pendingBalancePaise: 0,
    invoiceCount: 0,
    paidCount: 0,
    partialCount: 0,
    unpaidCount: 0,
    voidedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  // Create invoice modal state
  const [showCreate, setShowCreate] = useState(false);
  const [visitSearch, setVisitSearch] = useState("");
  const [visits, setVisits] = useState<BillableVisit[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<BillableVisit | null>(null);
  const [items, setItems] = useState<DraftItem[]>([
    { description: "OPD Consultation Fee", quantity: "1", unitPriceRupees: "500" },
  ]);
  const [collectNow, setCollectNow] = useState(true);
  const [initialMethod, setInitialMethod] = useState<PaymentMethod>("CASH");
  const [initialAmount, setInitialAmount] = useState("");
  const [initialRef, setInitialRef] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Detail modal state
  const [activeInvoice, setActiveInvoice] = useState<InvoiceDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payRef, setPayRef] = useState("");
  const [paying, setPaying] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("search", search.trim());
    if (statusFilter) qs.set("status", statusFilter);
    if (dateFilter) qs.set("date", dateFilter);

    fetch(`/api/billing/invoices?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          invoices?: InvoiceSummary[];
          summary?: BillingStats;
          error?: { code?: string; message?: string };
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError({
            code: json?.error?.code,
            message: json?.error?.message ?? "Could not load billing data.",
          });
          setLoading(false);
          return;
        }
        setError(null);
        setInvoices(json?.invoices ?? []);
        if (json?.summary) setSummary(json.summary);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError({ message: "Could not reach the billing server." });
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [search, statusFilter, dateFilter, refreshTick]);

  useEffect(() => {
    if (!showCreate) return;
    let active = true;
    const qs = new URLSearchParams();
    if (visitSearch.trim()) qs.set("search", visitSearch.trim());

    fetch(`/api/billing/visits?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { visits?: BillableVisit[] } | null;
        if (active && res.ok) setVisits(json?.visits ?? []);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [showCreate, visitSearch]);

  const draftTotalPaise = items.reduce((sum, item) => {
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    return sum + qty * toPaise(item.unitPriceRupees);
  }, 0);

  async function openInvoiceDetail(invoiceId: string) {
    setDetailError(null);
    setConfirmVoid(false);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/billing/invoices/${invoiceId}`, { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        invoice?: InvoiceDetail;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.invoice) {
        setDetailError(json?.error?.message ?? "Could not load invoice details.");
        return;
      }
      setActiveInvoice(json.invoice);
      setPayAmount(json.invoice.balancePaise > 0 ? String(json.invoice.balancePaise / 100) : "");
      setPayRef("");
      setPayMethod("CASH");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleCreateInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);

    if (!selectedVisit) {
      setCreateError("Please select an OPD visit to bill.");
      return;
    }

    const parsedItems = items
      .map((item) => ({
        description: item.description.trim(),
        quantity: Math.floor(Number(item.quantity) || 0),
        unitPricePaise: toPaise(item.unitPriceRupees),
      }))
      .filter((item) => item.description.length > 0 && item.quantity > 0);

    if (parsedItems.length === 0) {
      setCreateError("Add at least one valid line item.");
      return;
    }

    let initialPayment: { amountPaise: number; method: PaymentMethod; reference: string | null } | null = null;
    if (collectNow) {
      const amtPaise = initialAmount.trim() ? toPaise(initialAmount) : draftTotalPaise;
      if (amtPaise > 0) {
        if (amtPaise > draftTotalPaise) {
          setCreateError("Initial payment cannot exceed the invoice total.");
          return;
        }
        initialPayment = {
          amountPaise: amtPaise,
          method: initialMethod,
          reference: initialRef.trim() || null,
        };
      }
    }

    setCreating(true);
    try {
      const res = await fetch("/api/billing/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedVisit.patientId,
          visitId: selectedVisit.visitId,
          items: parsedItems,
          initialPayment,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        invoice?: InvoiceDetail;
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.invoice) {
        setCreateError(json?.error?.message ?? "Failed to create invoice.");
        return;
      }

      setShowCreate(false);
      setSelectedVisit(null);
      setItems([{ description: "OPD Consultation Fee", quantity: "1", unitPriceRupees: "500" }]);
      setInitialAmount("");
      setInitialRef("");
      setRefreshTick((t) => t + 1);
      setActiveInvoice(json.invoice);
      setPayAmount(json.invoice.balancePaise > 0 ? String(json.invoice.balancePaise / 100) : "");
    } finally {
      setCreating(false);
    }
  }

  async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeInvoice) return;
    setDetailError(null);
    const amountPaise = toPaise(payAmount);
    if (amountPaise <= 0) {
      setDetailError("Enter a payment amount greater than zero.");
      return;
    }

    setPaying(true);
    try {
      const res = await fetch(`/api/billing/invoices/${activeInvoice.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountPaise,
          method: payMethod,
          reference: payRef.trim() || null,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        invoice?: InvoiceDetail;
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.invoice) {
        setDetailError(json?.error?.message ?? "Could not record payment.");
        return;
      }

      setActiveInvoice(json.invoice);
      setPayAmount(json.invoice.balancePaise > 0 ? String(json.invoice.balancePaise / 100) : "");
      setPayRef("");
      setRefreshTick((t) => t + 1);
    } finally {
      setPaying(false);
    }
  }

  async function handleVoidInvoice() {
    if (!activeInvoice) return;
    setDetailError(null);
    setPaying(true);
    try {
      const res = await fetch(`/api/billing/invoices/${activeInvoice.id}/void`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => null)) as {
        invoice?: InvoiceDetail;
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.invoice) {
        setDetailError(json?.error?.message ?? "Could not void invoice.");
        return;
      }

      setActiveInvoice(json.invoice);
      setConfirmVoid(false);
      setRefreshTick((t) => t + 1);
    } finally {
      setPaying(false);
    }
  }

  function addPreset(preset: { description: string; rupees: string }) {
    setItems((prev) => [
      ...prev,
      { description: preset.description, quantity: "1", unitPriceRupees: preset.rupees },
    ]);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            OPD Workspace
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">
            Billing
          </h1>
          <p className="text-sm text-slate-500">
            Invoices, line items, and patient payments linked to OPD visits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          New Invoice
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="font-semibold">
            {error.code === "BILLING_SCHEMA_MISSING"
              ? "Billing database tables need to be installed"
              : "Unable to load Billing"}
          </p>
          <p className="mt-1 text-xs">{error.message}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Invoiced</span>
            <ReceiptText className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-xl font-bold text-slate-900">{formatInr(summary.totalInvoicedPaise)}</p>
          <p className="mt-0.5 text-xs text-slate-500">{summary.invoiceCount} total invoice(s)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Collected</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-emerald-700">{formatInr(summary.totalCollectedPaise)}</p>
          <p className="mt-0.5 text-xs text-slate-500">{summary.paidCount} paid in full</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Balance</span>
            <CreditCard className="h-4 w-4 text-rose-500" />
          </div>
          <p className="text-xl font-bold text-rose-700">{formatInr(summary.pendingBalancePaise)}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {summary.unpaidCount} unpaid • {summary.partialCount} partial
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Voided</span>
            <Ban className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-xl font-bold text-slate-700">{summary.voidedCount}</p>
          <p className="mt-0.5 text-xs text-slate-500">Preserved for audit</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, patient name, ID, or phone..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
        >
          <option value="">All statuses</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIAL">Partial</option>
          <option value="PAID">Paid</option>
          <option value="VOIDED">Voided</option>
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
        />

        {dateFilter ? (
          <button
            type="button"
            onClick={() => setDateFilter("")}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Clear date
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">OPD Visit</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Balance</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Loading invoices...
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No invoices found yet. Click <strong>New Invoice</strong> to bill a patient visit.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openInvoiceDetail(inv.id)}
                      className="font-mono text-sm font-semibold text-teal-800 hover:underline"
                    >
                      {inv.invoiceNumber}
                    </button>
                    <p className="text-xs text-slate-500">
                      {inv.itemCount} item(s) • {inv.createdAt.slice(0, 10)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/patients/${inv.patientId}`}
                      className="font-medium text-slate-900 hover:text-teal-700 hover:underline"
                    >
                      {inv.patientName}
                    </Link>
                    <p className="text-xs text-slate-500">{inv.patientNumber}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    Token #{inv.visitTokenNumber}
                    <p className="text-xs text-slate-500">{inv.visitDateKey}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    {formatInr(inv.totalPaise)}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-700">
                    {formatInr(inv.paidPaise)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    {formatInr(inv.balancePaise)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[inv.status]}`}
                    >
                      {inv.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Invoice Modal */}
      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Create Invoice</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError ? (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {createError}
              </div>
            ) : null}

            <form onSubmit={handleCreateInvoice} className="space-y-5">
              {/* Visit selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  1. Link to Patient &amp; OPD Visit *
                </label>
                {selectedVisit ? (
                  <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm">
                    <div>
                      <p className="font-semibold text-teal-900">
                        {selectedVisit.patientName} ({selectedVisit.patientNumber})
                      </p>
                      <p className="text-xs text-teal-800">
                        Token #{selectedVisit.tokenNumber} • {selectedVisit.visitDateKey}
                        {selectedVisit.reason ? ` • ${selectedVisit.reason}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedVisit(null)}
                      className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={visitSearch}
                      onChange={(e) => setVisitSearch(e.target.value)}
                      placeholder="Search patient name, ID, or phone to pick a visit..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                    />
                    <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                      {visits.length === 0 ? (
                        <p className="p-3 text-xs text-slate-500">
                          No OPD visits found. Register a patient visit in OPD &amp; Tokens first.
                        </p>
                      ) : (
                        visits.map((v) => (
                          <button
                            key={v.visitId}
                            type="button"
                            onClick={() => setSelectedVisit(v)}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
                          >
                            <div>
                              <p className="font-medium text-slate-900">{v.patientName}</p>
                              <p className="text-xs text-slate-500">
                                {v.patientNumber} • Token #{v.tokenNumber} • {v.visitDateKey}
                              </p>
                            </div>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              {v.status}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Line items */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    2. Line Items
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => addPreset(p)}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                      >
                        + {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2">
                      <input
                        required
                        placeholder="Description"
                        value={item.description}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, description: e.target.value } : row,
                            ),
                          )
                        }
                        className="col-span-6 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, quantity: e.target.value } : row,
                            ),
                          )
                        }
                        className="col-span-2 rounded-xl border border-slate-300 px-2.5 py-2 text-sm outline-none focus:border-teal-600"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        placeholder="₹ Rate"
                        value={item.unitPriceRupees}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, unitPriceRupees: e.target.value } : row,
                            ),
                          )
                        }
                        className="col-span-3 rounded-xl border border-slate-300 px-2.5 py-2 text-sm outline-none focus:border-teal-600"
                      />
                      <button
                        type="button"
                        disabled={items.length === 1}
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 flex justify-center rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                        title="Remove line item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        { description: "", quantity: "1", unitPriceRupees: "0" },
                      ])
                    }
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    + Add blank row
                  </button>
                  <p className="text-base font-bold text-slate-900">
                    Total: {formatInr(draftTotalPaise)}
                  </p>
                </div>
              </div>

              {/* Optional immediate payment */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={collectNow}
                    onChange={(e) => setCollectNow(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700"
                  />
                  Collect payment now
                </label>

                {collectNow ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Amount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder={String(draftTotalPaise / 100)}
                        value={initialAmount}
                        onChange={(e) => setInitialAmount(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Method
                      </label>
                      <select
                        value={initialMethod}
                        onChange={(e) => setInitialMethod(e.target.value as PaymentMethod)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {Object.entries(METHOD_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Reference
                      </label>
                      <input
                        value={initialRef}
                        onChange={(e) => setInitialRef(e.target.value)}
                        placeholder="UPI ID / Txn #"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {creating ? "Saving..." : "Create Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Invoice Detail Modal */}
      {activeInvoice || detailLoading ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 print:static print:bg-white print:p-0">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl print:max-h-none print:shadow-none">
            {detailLoading && !activeInvoice ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading invoice...</p>
            ) : activeInvoice ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-xl font-bold text-slate-900">
                        {activeInvoice.invoiceNumber}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[activeInvoice.status]}`}
                      >
                        {activeInvoice.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      <Link
                        href={`/patients/${activeInvoice.patientId}`}
                        className="font-medium text-teal-800 hover:underline"
                      >
                        {activeInvoice.patientName}
                      </Link>{" "}
                      ({activeInvoice.patientNumber}) • Token #{activeInvoice.visitTokenNumber} •{" "}
                      {activeInvoice.visitDateKey}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveInvoice(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {detailError ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                    {detailError}
                  </div>
                ) : null}

                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Description</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 pr-3 text-right">Rate</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeInvoice.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-3 text-slate-900">{item.description}</td>
                        <td className="py-2 pr-3 text-right text-slate-700">{item.quantity}</td>
                        <td className="py-2 pr-3 text-right text-slate-700">
                          {formatInr(item.unitPricePaise)}
                        </td>
                        <td className="py-2 text-right font-medium text-slate-900">
                          {formatInr(item.lineTotalPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex justify-end border-t border-slate-200 pt-3">
                  <dl className="w-60 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Total</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatInr(activeInvoice.totalPaise)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Paid</dt>
                      <dd className="font-semibold text-emerald-700">
                        {formatInr(activeInvoice.paidPaise)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 pt-1">
                      <dt className="font-medium text-slate-700">Balance Due</dt>
                      <dd className="font-bold text-rose-700">
                        {formatInr(activeInvoice.balancePaise)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Payment history */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Payment History
                  </h3>
                  {activeInvoice.payments.length === 0 ? (
                    <p className="text-xs text-slate-500">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                      {activeInvoice.payments.map((pay) => (
                        <div key={pay.id} className="flex items-center justify-between px-3.5 py-2.5">
                          <div>
                            <p className="font-medium text-slate-900">
                              {formatInr(pay.amountPaise)} • {METHOD_LABELS[pay.method]}
                            </p>
                            <p className="text-xs text-slate-500">
                              {new Date(pay.paidAt).toLocaleString()}
                              {pay.reference ? ` • Ref: ${pay.reference}` : ""}
                              {pay.receivedByName ? ` • By ${pay.receivedByName}` : ""}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Record payment form */}
                {activeInvoice.status !== "VOIDED" && activeInvoice.balancePaise > 0 ? (
                  <form
                    onSubmit={handleRecordPayment}
                    className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/50 p-4 print:hidden"
                  >
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-teal-900">
                      Record Payment
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        required
                        placeholder="Amount (₹)"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {Object.entries(METHOD_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <input
                        placeholder="Reference (optional)"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={paying}
                        className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                      >
                        {paying ? "Recording..." : "Add Payment"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Void action */}
                {activeInvoice.status !== "VOIDED" ? (
                  <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 print:hidden">
                    {confirmVoid ? (
                      <>
                        <span className="text-xs text-rose-700">Void this invoice permanently?</span>
                        <button
                          type="button"
                          onClick={() => setConfirmVoid(false)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={paying}
                          onClick={handleVoidInvoice}
                          className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                        >
                          Confirm Void
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmVoid(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Void Invoice
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
