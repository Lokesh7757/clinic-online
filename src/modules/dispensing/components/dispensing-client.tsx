"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  History,
  Package,
  Pill,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";

type TabKey = "PENDING" | "PARTIALLY_DISPENSED" | "FULLY_DISPENSED" | "HISTORY" | "RETURNS" | "STOCK";

interface DashboardSummary {
  awaitingCount: number;
  partialCount: number;
  completedCount: number;
  unitsDispensedToday: number;
  lowStockCount: number;
  expiredBatchCount: number;
}

interface QueueRow {
  prescriptionId: string;
  prescriptionNumber: string;
  prescriptionDate: string;
  prescriptionStatus: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  phone: string | null;
  tokenNumber: number | null;
  doctorName: string | null;
  totalMedicines: number;
  inHouseCount: number;
  pendingMedicines: number;
  dispensingStatus: "PENDING" | "PARTIALLY_DISPENSED" | "FULLY_DISPENSED" | "CANCELLED";
}

interface EligibleBatch {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  availableQuantity: number;
  purchaseRatePaise: number;
  sellingPricePaise: number;
  supplierName?: string;
}

interface RxDetailItem {
  prescriptionItemId: string;
  medicineId: string | null;
  medicineName: string;
  genericName: string | null;
  strength: string | null;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  route: string | null;
  foodInstructions: string | null;
  prescribedQuantity: number;
  previouslyDispensedQuantity: number;
  remainingQuantity: number;
  pharmacyType: "IN_HOUSE" | "EXTERNAL";
  dispensingStatus: "EXTERNAL" | "PENDING" | "PARTIAL" | "COMPLETED";
  eligibleBatches: EligibleBatch[];
  suggestedFefo: {
    allocations: Array<{
      batchId: string;
      batchNumber: string;
      expiryDate: string;
      quantity: number;
      purchaseRatePaise: number;
      sellingPricePaise: number;
    }>;
    allocatedQuantity: number;
    shortfallQuantity: number;
  };
}

interface RxDetailResponse {
  prescription: {
    prescriptionId: string;
    prescriptionNumber: string;
    prescriptionDate: string;
    status: string;
    diagnosis: string | null;
    generalAdvice: string | null;
    followUpDate: string | null;
    doctorName: string | null;
  };
  patient: {
    patientId: string;
    patientNumber: string;
    patientName: string;
    age: number | null;
    gender: string | null;
    phone: string | null;
    visitId: string | null;
    visitDate: string | null;
    tokenNumber: number | null;
  };
  items: RxDetailItem[];
}

interface HistoryRow {
  dispensingId: string;
  dispensingNumber: string;
  prescriptionId: string;
  prescriptionNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  dispensedAt: string;
  status: string;
  billingStatus: string;
  invoiceNumber: string | null;
  totalAmountPaise: number;
  itemCount: number;
  dispensedByName: string | null;
}

interface DispensingRecordDetail {
  dispensingId: string;
  dispensingNumber: string;
  prescriptionNumber: string;
  patientNumber: string;
  patientName: string;
  phone: string | null;
  tokenNumber: number | null;
  dispensedAt: string;
  status: string;
  billingStatus: string;
  invoiceNumber: string | null;
  paymentStatus: string;
  totalAmountPaise: number;
  notes: string | null;
  dispensedByName: string | null;
  items: Array<{
    dispensingItemId: string;
    medicineId: string;
    medicineName: string;
    strength: string | null;
    prescribedQuantity: number;
    previouslyDispensedQuantity: number;
    dispensedQuantity: number;
    sellingPricePaise: number;
    lineTotalPaise: number;
    allocations: Array<{
      allocationId: string;
      batchId: string;
      batchNumber: string;
      expiryDate: string;
      quantityDispensed: number;
      returnedQuantity: number;
      purchasePricePaise: number;
      sellingPricePaise: number;
    }>;
  }>;
}

interface ReturnRow {
  returnId: string;
  returnNumber: string;
  dispensingId: string;
  dispensingNumber: string;
  patientName: string;
  returnDate: string;
  returnReason: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  totalRefundPaise: number;
  processedByName: string | null;
  approvedByName: string | null;
  itemCount: number;
}

interface AvailableBatchRow {
  batchId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  availableQuantity: number;
  purchaseRatePaise: number;
  sellingPricePaise: number;
  supplierName: string;
}

const formatInr = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100);

function QueueStatusBadge({ status }: { status: QueueRow["dispensingStatus"] }) {
  const map: Record<QueueRow["dispensingStatus"], { label: string; cls: string }> = {
    PENDING: { label: "Pending", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
    PARTIALLY_DISPENSED: { label: "Partial", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
    FULLY_DISPENSED: { label: "Completed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
    CANCELLED: { label: "Cancelled", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  };
  const cfg = map[status];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function DispensingClient() {
  const [activeTab, setActiveTab] = useState<TabKey>("PENDING");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [summary, setSummary] = useState<DashboardSummary>({
    awaitingCount: 0,
    partialCount: 0,
    completedCount: 0,
    unitsDispensedToday: 0,
    lowStockCount: 0,
    expiredBatchCount: 0,
  });
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [stockBatches, setStockBatches] = useState<AvailableBatchRow[]>([]);

  // Workspace modal state
  const [rxDetail, setRxDetail] = useState<RxDetailResponse | null>(null);
  const [loadingRx, setLoadingRx] = useState(false);
  const [allocDraft, setAllocDraft] = useState<Record<string, Array<{ batchId: string; quantity: number }>>>({});
  const [dispNotes, setDispNotes] = useState("");
  const [reviewStep, setReviewStep] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [confirming, setConfirming] = useState(false);

  // Receipt modal state
  const [receiptRecord, setReceiptRecord] = useState<DispensingRecordDetail | null>(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  // Return modal state
  const [returnTarget, setReturnTarget] = useState<DispensingRecordDetail | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [returnLines, setReturnLines] = useState<
    Array<{
      dispensingItemId: string;
      batchId: string;
      medicineName: string;
      batchNumber: string;
      maxReturnable: number;
      returnQuantity: number;
      disposition: "RESTOCK" | "QUARANTINE";
    }>
  >([]);
  const [savingReturn, setSavingReturn] = useState(false);

  const reload = useCallback(() => setRefreshTick((t) => t + 1), []);

  useEffect(() => {
    let active = true;
    const qp = new URLSearchParams();
    if (search.trim()) qp.set("search", search.trim());
    if (dateFilter) qp.set("date", dateFilter);

    Promise.all([
      fetch(`/api/dispensing?${qp.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load dispensing queue.");
        return d;
      }),
      fetch(`/api/dispensing/history?${qp.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load dispensing history.");
        return d;
      }),
      fetch("/api/dispensing/returns").then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load returns.");
        return d;
      }),
      fetch("/api/dispensing/available-batches").then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load available batches.");
        return d;
      }),
    ])
      .then(([qData, hData, rData, bData]) => {
        if (!active) return;
        setSummary(qData.summary);
        setQueue(qData.queue ?? []);
        setHistory(hData.history ?? []);
        setReturns(rData.returns ?? []);
        setStockBatches(bData.batches ?? []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load dispensing data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick, search, dateFilter]);

  const filteredQueue = useMemo(() => {
    if (activeTab === "PENDING" || activeTab === "PARTIALLY_DISPENSED" || activeTab === "FULLY_DISPENSED") {
      return queue.filter((q) => q.dispensingStatus === activeTab);
    }
    return queue;
  }, [queue, activeTab]);

  async function openPrescriptionWorkspace(prescriptionId: string) {
    setLoadingRx(true);
    setError(null);
    setReviewStep(false);
    setDispNotes("");
    setIdempotencyKey(`disp-${prescriptionId}-${crypto.randomUUID()}`);
    try {
      const res = await fetch(`/api/dispensing/${prescriptionId}`);
      const data = (await res.json()) as RxDetailResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to load prescription details.");
      setRxDetail(data);
      const initialDraft: Record<string, Array<{ batchId: string; quantity: number }>> = {};
      for (const item of data.items) {
        if (item.pharmacyType === "IN_HOUSE" && item.remainingQuantity > 0 && item.suggestedFefo.allocations.length > 0) {
          initialDraft[item.prescriptionItemId] = item.suggestedFefo.allocations.map((a) => ({
            batchId: a.batchId,
            quantity: a.quantity,
          }));
        }
      }
      setAllocDraft(initialDraft);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to open prescription.");
    } finally {
      setLoadingRx(false);
    }
  }

  const workspaceTotals = useMemo(() => {
    if (!rxDetail) return { itemCount: 0, totalUnits: 0, totalPaise: 0 };
    let itemCount = 0;
    let totalUnits = 0;
    let totalPaise = 0;
    for (const item of rxDetail.items) {
      if (item.pharmacyType !== "IN_HOUSE") continue;
      const allocs = (allocDraft[item.prescriptionItemId] ?? []).filter((a) => a.quantity > 0);
      if (allocs.length === 0) continue;
      itemCount += 1;
      for (const a of allocs) {
        const batch = item.eligibleBatches.find((b) => b.batchId === a.batchId);
        totalUnits += a.quantity;
        totalPaise += a.quantity * (batch?.sellingPricePaise ?? 0);
      }
    }
    return { itemCount, totalUnits, totalPaise };
  }, [rxDetail, allocDraft]);

  async function handleConfirmDispensing() {
    if (!rxDetail) return;
    setConfirming(true);
    setError(null);
    try {
      const itemsPayload = rxDetail.items
        .filter((i) => i.pharmacyType === "IN_HOUSE")
        .map((i) => {
          const allocations = (allocDraft[i.prescriptionItemId] ?? []).filter((a) => a.quantity > 0);
          const qty = allocations.reduce((s, a) => s + a.quantity, 0);
          return { prescriptionItemId: i.prescriptionItemId, quantityToDispense: qty, allocations };
        })
        .filter((i) => i.quantityToDispense > 0);

      if (itemsPayload.length === 0) {
        throw new Error("Select at least one in-house medicine quantity to dispense.");
      }

      const res = await fetch("/api/dispensing/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prescriptionId: rxDetail.prescription.prescriptionId,
          idempotencyKey,
          notes: dispNotes || null,
          items: itemsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Dispensing confirmation failed.");

      setNotice(
        `Dispensed ${data.dispensingNumber} (${formatInr(data.totalAmountPaise)}). Invoice: ${data.invoiceNumber ?? data.billingStatus}.`,
      );
      setRxDetail(null);
      setReviewStep(false);
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to confirm dispensing.");
    } finally {
      setConfirming(false);
    }
  }

  async function openReceipt(dispensingId: string) {
    setLoadingReceipt(true);
    setError(null);
    try {
      const res = await fetch(`/api/dispensing/records/${dispensingId}/receipt`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load receipt.");
      setReceiptRecord(data.receipt);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load receipt.");
    } finally {
      setLoadingReceipt(false);
    }
  }

  async function openReturnModal(dispensingId: string) {
    setError(null);
    try {
      const res = await fetch(`/api/dispensing/records/${dispensingId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load dispensing record.");
      const rec = data.record as DispensingRecordDetail;
      setReturnTarget(rec);
      setReturnReason("");
      const lines: typeof returnLines = [];
      for (const item of rec.items) {
        for (const a of item.allocations) {
          const maxRet = a.quantityDispensed - a.returnedQuantity;
          if (maxRet > 0) {
            lines.push({
              dispensingItemId: item.dispensingItemId,
              batchId: a.batchId,
              medicineName: item.medicineName,
              batchNumber: a.batchNumber,
              maxReturnable: maxRet,
              returnQuantity: 0,
              disposition: "QUARANTINE",
            });
          }
        }
      }
      setReturnLines(lines);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to prepare return.");
    }
  }

  async function handleSubmitReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    setSavingReturn(true);
    setError(null);
    try {
      const items = returnLines
        .filter((l) => l.returnQuantity > 0)
        .map((l) => ({
          dispensingItemId: l.dispensingItemId,
          batchId: l.batchId,
          returnQuantity: l.returnQuantity,
          disposition: l.disposition,
          reason: returnReason,
        }));
      if (items.length === 0) throw new Error("Enter return quantity for at least one batch.");

      const res = await fetch("/api/dispensing/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dispensingId: returnTarget.dispensingId,
          returnReason,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create return request.");
      setReturnTarget(null);
      setNotice(`Return request ${data.returnRecord?.returnNumber ?? ""} created (pending approval).`);
      setActiveTab("RETURNS");
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create return.");
    } finally {
      setSavingReturn(false);
    }
  }

  async function handleApproveReturn(returnId: string, approve: boolean) {
    setError(null);
    try {
      const res = await fetch(`/api/dispensing/returns/${returnId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to process return approval.");
      setNotice(`Return ${data.returnRecord?.returnNumber ?? ""} ${approve ? "approved" : "rejected"}.`);
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to process return approval.");
    }
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode; count?: number }> = [
    { key: "PENDING", label: "Pending Prescriptions", icon: <ClipboardList className="h-4 w-4" />, count: summary.awaitingCount },
    { key: "PARTIALLY_DISPENSED", label: "Partial", icon: <Pill className="h-4 w-4" />, count: summary.partialCount },
    { key: "FULLY_DISPENSED", label: "Completed", icon: <CheckCircle2 className="h-4 w-4" />, count: summary.completedCount },
    { key: "HISTORY", label: "History", icon: <History className="h-4 w-4" />, count: history.length },
    { key: "RETURNS", label: "Returns", icon: <RotateCcw className="h-4 w-4" />, count: returns.length },
    { key: "STOCK", label: "Stock Availability", icon: <Package className="h-4 w-4" />, count: stockBatches.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Medicine Dispensing</h1>
          <p className="text-sm text-slate-500">
            Dispense finalized prescriptions with FEFO batch selection, atomic stock deduction, and billing sync.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 print:hidden">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}><X className="h-4 w-4" /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 print:hidden">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6 print:hidden">
        {[
          { label: "Awaiting", value: summary.awaitingCount, cls: "text-amber-700" },
          { label: "Partial", value: summary.partialCount, cls: "text-sky-700" },
          { label: "Completed", value: summary.completedCount, cls: "text-emerald-700" },
          { label: "Units Today", value: summary.unitsDispensedToday, cls: "text-slate-900" },
          { label: "Low Stock", value: summary.lowStockCount, cls: "text-amber-700" },
          { label: "Expired Batches", value: summary.expiredBatchCount, cls: "text-red-700" },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{kpi.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${kpi.cls}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Filters + Tabs */}
      <div className="space-y-3 print:hidden">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, ID, mobile, RX #, token #, or DISP #..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${
                  active
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${active ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-600"}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading dispensing workspace...
        </div>
      ) : (
        <div className="print:hidden">
          {(activeTab === "PENDING" || activeTab === "PARTIALLY_DISPENSED" || activeTab === "FULLY_DISPENSED") && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">RX # / Date</th>
                    <th className="px-3 py-2.5">Patient</th>
                    <th className="px-3 py-2.5">Token</th>
                    <th className="px-3 py-2.5">Doctor</th>
                    <th className="px-3 py-2.5 text-right">Meds (Pending)</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredQueue.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                        No prescriptions in this queue.
                      </td>
                    </tr>
                  ) : (
                    filteredQueue.map((row) => (
                      <tr key={row.prescriptionId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-xs font-medium text-slate-900">{row.prescriptionNumber}</div>
                          <div className="text-xs text-slate-500">{row.prescriptionDate}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900">{row.patientName}</div>
                          <div className="text-xs text-slate-500">
                            {row.patientNumber} {row.phone ? `· ${row.phone}` : ""}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-700">
                          {row.tokenNumber !== null ? `#${row.tokenNumber}` : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{row.doctorName || "—"}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                          {row.totalMedicines} ({row.pendingMedicines})
                        </td>
                        <td className="px-3 py-2.5">
                          <QueueStatusBadge status={row.dispensingStatus} />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openPrescriptionWorkspace(row.prescriptionId)}
                            className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                          >
                            {row.pendingMedicines > 0 ? "Dispense" : "View"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "HISTORY" && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Dispensing #</th>
                    <th className="px-3 py-2.5">RX #</th>
                    <th className="px-3 py-2.5">Patient</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5">Billing</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                        No dispensing records yet.
                      </td>
                    </tr>
                  ) : (
                    history.map((h) => (
                      <tr key={h.dispensingId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono text-xs font-medium text-slate-900">{h.dispensingNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{h.prescriptionNumber}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900">{h.patientName}</div>
                          <div className="text-xs text-slate-500">{h.patientNumber}</div>
                        </td>
                        <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                          {new Date(h.dispensedAt).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                          {formatInr(h.totalAmountPaise)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {h.invoiceNumber || h.billingStatus}
                        </td>
                        <td className="px-3 py-2.5 text-xs font-medium text-slate-700">{h.status}</td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => openReceipt(h.dispensingId)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5" /> Receipt
                            </button>
                            <button
                              type="button"
                              onClick={() => openReturnModal(h.dispensingId)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Return
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "RETURNS" && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Return #</th>
                    <th className="px-3 py-2.5">Dispensing #</th>
                    <th className="px-3 py-2.5">Patient</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5 text-right">Refund Value</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {returns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                        No medicine returns recorded.
                      </td>
                    </tr>
                  ) : (
                    returns.map((r) => (
                      <tr key={r.returnId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono text-xs font-medium text-slate-900">{r.returnNumber}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{r.dispensingNumber}</td>
                        <td className="px-3 py-2.5 text-slate-800">{r.patientName}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{r.returnReason}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">
                          {formatInr(r.totalRefundPaise)}
                        </td>
                        <td className="px-3 py-2.5 text-xs font-medium text-slate-700">{r.status}</td>
                        <td className="px-3 py-2.5 text-right">
                          {r.status === "PENDING_APPROVAL" ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleApproveReturn(r.returnId, true)}
                                className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApproveReturn(r.returnId, false)}
                                className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">{r.approvedByName || "Processed"}</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "STOCK" && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Medicine</th>
                    <th className="px-3 py-2.5">Batch #</th>
                    <th className="px-3 py-2.5">Expiry (FEFO)</th>
                    <th className="px-3 py-2.5">Supplier</th>
                    <th className="px-3 py-2.5 text-right">Available</th>
                    <th className="px-3 py-2.5 text-right">Selling Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockBatches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                        No active unexpired stock batches available.
                      </td>
                    </tr>
                  ) : (
                    stockBatches.map((b) => (
                      <tr key={b.batchId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-medium text-slate-900">{b.medicineName}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-700">{b.batchNumber}</td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-700">{b.expiryDate}</td>
                        <td className="px-3 py-2.5 text-slate-600">{b.supplierName}</td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">{b.availableQuantity}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">{formatInr(b.sellingPricePaise)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Dispensing Workspace Modal */}
      {(rxDetail || loadingRx) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 print:hidden">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            {loadingRx ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading prescription details...</p>
            ) : rxDetail ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {rxDetail.prescription.prescriptionNumber} — {rxDetail.patient.patientName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Patient ID: {rxDetail.patient.patientNumber} · Token #{rxDetail.patient.tokenNumber ?? "—"} · Rx Date: {rxDetail.prescription.prescriptionDate} · Dr. {rxDetail.prescription.doctorName ?? "—"}
                    </p>
                  </div>
                  <button type="button" onClick={() => setRxDetail(null)}>
                    <X className="h-5 w-5 text-slate-400 hover:text-slate-700" />
                  </button>
                </div>

                {rxDetail.prescription.diagnosis && (
                  <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <span className="font-semibold">Diagnosis:</span> {rxDetail.prescription.diagnosis}
                  </div>
                )}

                {!reviewStep ? (
                  <div className="space-y-3">
                    {rxDetail.items.map((item) => {
                      const isExternal = item.pharmacyType === "EXTERNAL";
                      const allocs = allocDraft[item.prescriptionItemId] ?? [];
                      return (
                        <div key={item.prescriptionItemId} className="rounded-lg border border-slate-200 p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-slate-900">
                                  {item.medicineName} {item.strength ?? ""}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                    isExternal ? "bg-slate-100 text-slate-600" : "bg-teal-50 text-teal-700"
                                  }`}
                                >
                                  {isExternal ? "EXTERNAL (Info only)" : "IN_HOUSE"}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">
                                {[item.dosage, item.frequency, item.duration, item.route, item.foodInstructions].filter(Boolean).join(" · ") || "—"}
                              </p>
                            </div>
                            <div className="text-right text-xs tabular-nums">
                              <div>Prescribed: <strong>{item.prescribedQuantity}</strong></div>
                              <div className="text-slate-500">
                                Dispensed: {item.previouslyDispensedQuantity} · Remaining: <strong>{item.remainingQuantity}</strong>
                              </div>
                            </div>
                          </div>

                          {!isExternal && item.remainingQuantity > 0 && (
                            <div className="mt-3 space-y-2 border-t border-slate-100 pt-2">
                              {item.eligibleBatches.length === 0 ? (
                                <p className="text-xs font-medium text-red-700">No eligible unexpired stock batches available.</p>
                              ) : (
                                <>
                                  {item.suggestedFefo.shortfallQuantity > 0 && (
                                    <p className="text-xs text-amber-800">
                                      FEFO note: Available stock covers {item.suggestedFefo.allocatedQuantity} of {item.remainingQuantity} units (shortfall {item.suggestedFefo.shortfallQuantity}).
                                    </p>
                                  )}
                                  <div className="space-y-1.5">
                                    {item.eligibleBatches.map((batch) => {
                                      const currentQty = allocs.find((a) => a.batchId === batch.batchId)?.quantity ?? 0;
                                      return (
                                        <div key={batch.batchId} className="grid grid-cols-12 items-center gap-2 rounded bg-slate-50 px-2.5 py-1.5 text-xs">
                                          <div className="col-span-4 font-mono text-slate-800">
                                            {batch.batchNumber}
                                          </div>
                                          <div className="col-span-3 tabular-nums text-slate-600">
                                            Exp: {batch.expiryDate}
                                          </div>
                                          <div className="col-span-2 text-right tabular-nums text-slate-700">
                                            Avail: {batch.availableQuantity}
                                          </div>
                                          <div className="col-span-3 flex items-center justify-end gap-2">
                                            <span className="tabular-nums text-slate-500">{formatInr(batch.sellingPricePaise)}</span>
                                            <input
                                              type="number"
                                              min={0}
                                              max={Math.min(batch.availableQuantity, item.remainingQuantity)}
                                              value={currentQty}
                                              onChange={(e) => {
                                                const nextVal = Math.max(
                                                  0,
                                                  Math.min(
                                                    batch.availableQuantity,
                                                    Number.parseInt(e.target.value || "0", 10) || 0,
                                                  ),
                                                );
                                                const others = allocs.filter((a) => a.batchId !== batch.batchId);
                                                setAllocDraft({
                                                  ...allocDraft,
                                                  [item.prescriptionItemId]: nextVal > 0
                                                    ? [...others, { batchId: batch.batchId, quantity: nextVal }]
                                                    : others,
                                                });
                                              }}
                                              className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs tabular-nums"
                                            />
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div>
                      <label className="text-xs font-medium text-slate-700">Dispensing Notes</label>
                      <input
                        value={dispNotes}
                        onChange={(e) => setDispNotes(e.target.value)}
                        placeholder="Optional counseling or partial-dispensing note..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                      <div className="text-sm text-slate-700 tabular-nums">
                        Selected: <strong>{workspaceTotals.itemCount}</strong> medicine(s), <strong>{workspaceTotals.totalUnits}</strong> units · Total: <strong>{formatInr(workspaceTotals.totalPaise)}</strong>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setRxDetail(null)}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={workspaceTotals.totalUnits === 0}
                          onClick={() => setReviewStep(true)}
                          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          Review & Confirm
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                      Confirming will atomically deduct stock from the selected batches, record StockMovements, and generate a linked billing invoice.
                    </div>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">
                      {rxDetail.items
                        .filter((i) => i.pharmacyType === "IN_HOUSE" && (allocDraft[i.prescriptionItemId] ?? []).some((a) => a.quantity > 0))
                        .map((i) => {
                          const allocs = (allocDraft[i.prescriptionItemId] ?? []).filter((a) => a.quantity > 0);
                          return (
                            <div key={i.prescriptionItemId} className="flex items-center justify-between py-2.5 text-sm">
                              <div>
                                <div className="font-medium text-slate-900">{i.medicineName}</div>
                                <div className="text-xs text-slate-500">
                                  {allocs.map((a) => {
                                    const b = i.eligibleBatches.find((x) => x.batchId === a.batchId);
                                    return `${b?.batchNumber ?? a.batchId}: ${a.quantity}`;
                                  }).join(" · ")}
                                </div>
                              </div>
                              <div className="text-right font-medium tabular-nums text-slate-900">
                                {allocs.reduce((s, a) => s + a.quantity, 0)} units
                              </div>
                            </div>
                          );
                        })}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                      <span className="text-base font-semibold tabular-nums text-slate-900">
                        Total Amount: {formatInr(workspaceTotals.totalPaise)}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewStep(false)}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={confirming}
                          onClick={handleConfirmDispensing}
                          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                        >
                          {confirming ? "Confirming..." : "Confirm Dispensing"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {(receiptRecord || loadingReceipt) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 print:static print:bg-white print:p-0">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl print:max-h-none print:shadow-none">
            {loadingReceipt ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading receipt...</p>
            ) : receiptRecord ? (
              <div className="space-y-4">
                <div className="print-avoid-break flex items-center justify-between border-b border-slate-300 pb-3">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Clinic Desk</h2>
                    <p className="text-xs text-slate-600">Medicine Dispensing Receipt</p>
                  </div>
                  <div className="text-right text-xs text-slate-700">
                    <div className="font-mono font-semibold">{receiptRecord.dispensingNumber}</div>
                    <div>{new Date(receiptRecord.dispensedAt).toLocaleString("en-IN")}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs text-slate-700">
                  <div>
                    <div><strong>Patient:</strong> {receiptRecord.patientName} ({receiptRecord.patientNumber})</div>
                    <div><strong>Phone:</strong> {receiptRecord.phone || "—"}</div>
                  </div>
                  <div className="text-right">
                    <div><strong>Prescription:</strong> {receiptRecord.prescriptionNumber}</div>
                    <div><strong>Token:</strong> {receiptRecord.tokenNumber !== null ? `#${receiptRecord.tokenNumber}` : "—"}</div>
                  </div>
                </div>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-slate-400 text-left">
                      <th className="py-1.5">Medicine</th>
                      <th className="py-1.5">Batch / Expiry</th>
                      <th className="py-1.5 text-right">Qty</th>
                      <th className="py-1.5 text-right">Unit Price</th>
                      <th className="py-1.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {receiptRecord.items.map((item) => (
                      <tr key={item.dispensingItemId}>
                        <td className="py-2 font-medium text-slate-900">
                          {item.medicineName} {item.strength ?? ""}
                        </td>
                        <td className="py-2 text-slate-600">
                          {item.allocations.map((a) => `${a.batchNumber} (${a.expiryDate}) × ${a.quantityDispensed}`).join(", ")}
                        </td>
                        <td className="py-2 text-right tabular-nums">{item.dispensedQuantity}</td>
                        <td className="py-2 text-right tabular-nums">{formatInr(item.sellingPricePaise)}</td>
                        <td className="py-2 text-right font-medium tabular-nums">{formatInr(item.lineTotalPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-between border-t border-slate-400 pt-3 text-sm">
                  <div className="text-xs text-slate-600">
                    Invoice: {receiptRecord.invoiceNumber || "—"} · Payment: {receiptRecord.paymentStatus}
                  </div>
                  <div className="font-bold tabular-nums text-slate-900">
                    Grand Total: {formatInr(receiptRecord.totalAmountPaise)}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 print:hidden">
                  <button
                    type="button"
                    onClick={() => setReceiptRecord(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                  >
                    <Printer className="h-4 w-4" /> Print Receipt
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Return Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 print:hidden">
          <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                Medicine Return — {returnTarget.dispensingNumber}
              </h2>
              <button type="button" onClick={() => setReturnTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSubmitReturn} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Return Reason *</label>
                <input
                  required
                  minLength={3}
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                {returnLines.map((line, idx) => (
                  <div key={`${line.dispensingItemId}-${line.batchId}`} className="grid grid-cols-12 items-center gap-2 rounded bg-slate-50 p-2 text-xs">
                    <div className="col-span-5">
                      <div className="font-medium text-slate-900">{line.medicineName}</div>
                      <div className="font-mono text-slate-500">Batch {line.batchNumber} (max {line.maxReturnable})</div>
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        min={0}
                        max={line.maxReturnable}
                        value={line.returnQuantity}
                        onChange={(e) => {
                          const next = [...returnLines];
                          next[idx] = { ...line, returnQuantity: Math.max(0, Math.min(line.maxReturnable, Number.parseInt(e.target.value || "0", 10) || 0)) };
                          setReturnLines(next);
                        }}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                      />
                    </div>
                    <div className="col-span-4">
                      <select
                        value={line.disposition}
                        onChange={(e) => {
                          const next = [...returnLines];
                          next[idx] = { ...line, disposition: e.target.value as "RESTOCK" | "QUARANTINE" };
                          setReturnLines(next);
                        }}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                      >
                        <option value="QUARANTINE">Quarantine (No restock)</option>
                        <option value="RESTOCK">Restock (Approval req.)</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReturnTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={savingReturn} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
                  {savingReturn ? "Submitting..." : "Submit Return"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
