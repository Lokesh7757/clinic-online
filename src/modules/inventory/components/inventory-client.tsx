"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  History,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Truck,
  X,
} from "lucide-react";

type TabKey = "overview" | "suppliers" | "purchases" | "batches" | "movements" | "alerts";

interface InventorySummary {
  activeMedicines: number;
  totalAvailableUnits: number;
  totalPurchaseValuePaise: number;
  totalSellingValuePaise: number;
  lowStockCount: number;
  outOfStockCount: number;
  nearExpiryBatchCount: number;
  expiredBatchCount: number;
}

interface StockItem {
  medicineId: string;
  name: string;
  genericName: string | null;
  brandName: string | null;
  strength: string | null;
  form: string | null;
  category: string | null;
  minimumStockLevel: number;
  reorderQuantity: number;
  availableQty: number;
  expiredQty: number;
  earliestExpiry: string | null;
  avgPurchaseRatePaise: number;
  currentSellingPricePaise: number;
  purchaseValuePaise: number;
  sellingValuePaise: number;
  stockStatus: "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";
}

interface SupplierItem {
  id: string;
  supplierName: string;
  contactPerson: string | null;
  mobileNumber: string | null;
  email: string | null;
  gstin: string | null;
  city: string | null;
  state: string | null;
  isActive: boolean;
  purchaseCount: number;
  totalPurchasedPaise: number;
  createdAt: string;
}

interface PurchaseItem {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNumber: string | null;
  purchaseDate: string;
  status: "DRAFT" | "RECEIVED" | "CANCELLED";
  paymentStatus: "PENDING" | "PARTIAL" | "PAID";
  grandTotalPaise: number;
  itemCount: number;
  confirmedAt: string | null;
}

interface BatchItem {
  batchId: string;
  medicineId: string;
  medicineName: string;
  supplierName: string;
  batchNumber: string;
  expiryDate: string;
  expiryStatus: "EXPIRED" | "EXPIRING_30" | "EXPIRING_60" | "EXPIRING_90" | "SAFE";
  receivedQuantity: number;
  availableQuantity: number;
  purchaseRatePaise: number;
  sellingPricePaise: number;
}

interface MovementItem {
  id: string;
  medicineName: string;
  batchNumber: string;
  movementType: string;
  quantityIn: number;
  quantityOut: number;
  balanceAfter: number;
  referenceId: string | null;
  reason: string | null;
  userName: string | null;
  createdAt: string;
}

interface PurchaseLineForm {
  medicineId: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  purchasedQuantity: string;
  freeQuantity: string;
  purchaseRateRupees: string;
  sellingPriceRupees: string;
  mrpRupees: string;
  discountRupees: string;
  taxRate: string;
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

const todayIso = () => new Date().toISOString().slice(0, 10);

const emptyLine = (medicineId = ""): PurchaseLineForm => ({
  medicineId,
  batchNumber: "",
  manufacturingDate: "",
  expiryDate: "",
  purchasedQuantity: "10",
  freeQuantity: "0",
  purchaseRateRupees: "0",
  sellingPriceRupees: "0",
  mrpRupees: "",
  discountRupees: "0",
  taxRate: "12",
});

function StockBadge({ status }: { status: StockItem["stockStatus"] }) {
  if (status === "OUT_OF_STOCK") {
    return (
      <span className="inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">
        Out of Stock
      </span>
    );
  }
  if (status === "LOW_STOCK") {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
        Low Stock
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
      In Stock
    </span>
  );
}

function ExpiryBadge({ status }: { status: BatchItem["expiryStatus"] }) {
  const styles: Record<BatchItem["expiryStatus"], string> = {
    EXPIRED: "bg-red-50 text-red-700 ring-red-200",
    EXPIRING_30: "bg-orange-50 text-orange-800 ring-orange-200",
    EXPIRING_60: "bg-amber-50 text-amber-800 ring-amber-200",
    EXPIRING_90: "bg-sky-50 text-sky-800 ring-sky-200",
    SAFE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  };
  const labels: Record<BatchItem["expiryStatus"], string> = {
    EXPIRED: "Expired",
    EXPIRING_30: "<= 30 days",
    EXPIRING_60: "<= 60 days",
    EXPIRING_90: "<= 90 days",
    SAFE: "Safe",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function InventoryClient() {
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [summary, setSummary] = useState<InventorySummary>({
    activeMedicines: 0,
    totalAvailableUnits: 0,
    totalPurchaseValuePaise: 0,
    totalSellingValuePaise: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    nearExpiryBatchCount: 0,
    expiredBatchCount: 0,
  });
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [purchases, setPurchases] = useState<PurchaseItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [movements, setMovements] = useState<MovementItem[]>([]);

  // Filters
  const [stockSearch, setStockSearch] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierStatus, setSupplierStatus] = useState("");
  const [purchaseFilter, setPurchaseFilter] = useState("");
  const [batchSearch, setBatchSearch] = useState("");
  const [batchExpiry, setBatchExpiry] = useState("");
  const [movementSearch, setMovementSearch] = useState("");

  // Supplier modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [supForm, setSupForm] = useState({
    supplierName: "",
    contactPerson: "",
    mobileNumber: "",
    email: "",
    gstin: "",
    city: "",
    state: "",
    address: "",
    notes: "",
  });
  const [savingSupplier, setSavingSupplier] = useState(false);

  // Purchase modal
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purSupplierId, setPurSupplierId] = useState("");
  const [purInvoiceNum, setPurInvoiceNum] = useState("");
  const [purDate, setPurDate] = useState(todayIso());
  const [purPayStatus, setPurPayStatus] = useState<"PENDING" | "PARTIAL" | "PAID">("PENDING");
  const [purDiscountRupees, setPurDiscountRupees] = useState("0");
  const [purOtherRupees, setPurOtherRupees] = useState("0");
  const [purNotes, setPurNotes] = useState("");
  const [purLines, setPurLines] = useState<PurchaseLineForm[]>([emptyLine()]);
  const [savingPurchase, setSavingPurchase] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Stock adjustment modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjMedicineId, setAdjMedicineId] = useState("");
  const [adjBatchId, setAdjBatchId] = useState("");
  const [adjType, setAdjType] = useState("STOCK_ADJUSTMENT_OUT");
  const [adjQty, setAdjQty] = useState("1");
  const [adjReason, setAdjReason] = useState("");
  const [adjNotes, setAdjNotes] = useState("");
  const [savingAdjustment, setSavingAdjustment] = useState(false);

  const reloadAll = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const overviewParams = new URLSearchParams();
    if (stockSearch.trim()) overviewParams.set("search", stockSearch.trim());
    if (stockFilter) overviewParams.set("stockStatus", stockFilter);

    const supParams = new URLSearchParams();
    if (supplierSearch.trim()) supParams.set("search", supplierSearch.trim());
    if (supplierStatus) supParams.set("status", supplierStatus);

    const purParams = new URLSearchParams();
    if (purchaseFilter) purParams.set("status", purchaseFilter);

    const batchParams = new URLSearchParams();
    if (batchSearch.trim()) batchParams.set("search", batchSearch.trim());
    if (batchExpiry) batchParams.set("expiryStatus", batchExpiry);

    const movParams = new URLSearchParams();
    if (movementSearch.trim()) movParams.set("search", movementSearch.trim());

    Promise.all([
      fetch(`/api/inventory?${overviewParams.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load inventory overview.");
        return d;
      }),
      fetch(`/api/inventory/suppliers?${supParams.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load suppliers.");
        return d;
      }),
      fetch(`/api/inventory/purchases?${purParams.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load purchases.");
        return d;
      }),
      fetch(`/api/inventory/batches?${batchParams.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load batches.");
        return d;
      }),
      fetch(`/api/inventory/movements?${movParams.toString()}`).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load stock movements.");
        return d;
      }),
    ])
      .then(([ov, sup, pur, bat, mov]) => {
        if (!active) return;
        setSummary(ov.summary);
        setStockItems(ov.items ?? []);
        setSuppliers(sup.suppliers ?? []);
        setPurchases(pur.purchases ?? []);
        setBatches(bat.batches ?? []);
        setMovements(mov.movements ?? []);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load inventory data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    refreshTick,
    stockSearch,
    stockFilter,
    supplierSearch,
    supplierStatus,
    purchaseFilter,
    batchSearch,
    batchExpiry,
    movementSearch,
  ]);

  const activeSuppliers = useMemo(() => suppliers.filter((s) => s.isActive), [suppliers]);

  const alertStock = useMemo(
    () => stockItems.filter((i) => i.stockStatus === "OUT_OF_STOCK" || i.stockStatus === "LOW_STOCK"),
    [stockItems],
  );
  const alertBatches = useMemo(
    () => batches.filter((b) => b.availableQuantity > 0 && b.expiryStatus !== "SAFE"),
    [batches],
  );

  const purchasePreview = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const l of purLines) {
      const qty = Math.max(0, Number.parseInt(l.purchasedQuantity || "0", 10) || 0);
      const rate = toPaise(l.purchaseRateRupees);
      const disc = toPaise(l.discountRupees);
      const taxRate = Math.max(0, Number.parseFloat(l.taxRate || "0") || 0);
      const net = Math.max(0, qty * rate - disc);
      const lineTax = Math.round((net * taxRate) / 100);
      subtotal += net;
      tax += lineTax;
    }
    const headerDisc = Math.min(toPaise(purDiscountRupees), subtotal);
    const other = toPaise(purOtherRupees);
    return {
      subtotal,
      tax,
      headerDisc,
      other,
      grandTotal: Math.max(0, subtotal - headerDisc + tax + other),
    };
  }, [purLines, purDiscountRupees, purOtherRupees]);

  function openNewSupplier() {
    setEditingSupplier(null);
    setSupForm({
      supplierName: "",
      contactPerson: "",
      mobileNumber: "",
      email: "",
      gstin: "",
      city: "",
      state: "",
      address: "",
      notes: "",
    });
    setSupplierModalOpen(true);
  }

  function openEditSupplier(s: SupplierItem) {
    setEditingSupplier(s);
    setSupForm({
      supplierName: s.supplierName,
      contactPerson: s.contactPerson ?? "",
      mobileNumber: s.mobileNumber ?? "",
      email: s.email ?? "",
      gstin: s.gstin ?? "",
      city: s.city ?? "",
      state: s.state ?? "",
      address: "",
      notes: "",
    });
    setSupplierModalOpen(true);
  }

  async function handleSaveSupplier(e: React.FormEvent) {
    e.preventDefault();
    setSavingSupplier(true);
    setError(null);
    try {
      const url = editingSupplier
        ? `/api/inventory/suppliers/${editingSupplier.id}`
        : "/api/inventory/suppliers";
      const method = editingSupplier ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save supplier.");
      setSupplierModalOpen(false);
      setNotice(editingSupplier ? "Supplier updated." : "Supplier added.");
      reloadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save supplier.");
    } finally {
      setSavingSupplier(false);
    }
  }

  async function handleToggleSupplier(s: SupplierItem) {
    setError(null);
    try {
      const res = await fetch(`/api/inventory/suppliers/${s.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !s.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update supplier status.");
      setNotice(`${s.supplierName} marked ${!s.isActive ? "active" : "inactive"}.`);
      reloadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update supplier status.");
    }
  }

  function openNewPurchase() {
    setPurSupplierId(activeSuppliers[0]?.id ?? "");
    setPurInvoiceNum("");
    setPurDate(todayIso());
    setPurPayStatus("PENDING");
    setPurDiscountRupees("0");
    setPurOtherRupees("0");
    setPurNotes("");
    setPurLines([emptyLine(stockItems[0]?.medicineId ?? "")]);
    setPurchaseModalOpen(true);
  }

  async function handleCreatePurchase(e: React.FormEvent) {
    e.preventDefault();
    setSavingPurchase(true);
    setError(null);
    try {
      const payload = {
        supplierId: purSupplierId,
        supplierInvoiceNumber: purInvoiceNum || null,
        purchaseDate: purDate,
        paymentStatus: purPayStatus,
        discountPaise: toPaise(purDiscountRupees),
        otherChargesPaise: toPaise(purOtherRupees),
        notes: purNotes || null,
        items: purLines.map((l) => ({
          medicineId: l.medicineId,
          batchNumber: l.batchNumber,
          manufacturingDate: l.manufacturingDate || null,
          expiryDate: l.expiryDate,
          purchasedQuantity: Number.parseInt(l.purchasedQuantity || "0", 10),
          freeQuantity: Number.parseInt(l.freeQuantity || "0", 10) || 0,
          purchaseRatePaise: toPaise(l.purchaseRateRupees),
          sellingPricePaise: toPaise(l.sellingPriceRupees),
          mrpPaise: l.mrpRupees ? toPaise(l.mrpRupees) : null,
          discountPaise: toPaise(l.discountRupees),
          taxRate: Number.parseFloat(l.taxRate || "0") || 0,
        })),
      };
      const res = await fetch("/api/inventory/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save purchase draft.");
      setPurchaseModalOpen(false);
      setNotice(`Purchase draft ${data.purchase?.purchaseNumber ?? ""} created. Confirm it to add stock.`);
      setActiveTab("purchases");
      reloadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save purchase draft.");
    } finally {
      setSavingPurchase(false);
    }
  }

  async function handleConfirmPurchase(purchase: PurchaseItem) {
    setConfirmingId(purchase.id);
    setError(null);
    try {
      const res = await fetch(`/api/inventory/purchases/${purchase.id}/confirm`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to confirm purchase.");
      setNotice(`Purchase ${purchase.purchaseNumber} confirmed. Batches and stock ledger updated.`);
      reloadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to confirm purchase.");
    } finally {
      setConfirmingId(null);
    }
  }

  function openAdjustmentModal(batch?: BatchItem) {
    setAdjMedicineId(batch?.medicineId ?? batches[0]?.medicineId ?? "");
    setAdjBatchId(batch?.batchId ?? batches[0]?.batchId ?? "");
    setAdjType("STOCK_ADJUSTMENT_OUT");
    setAdjQty("1");
    setAdjReason("");
    setAdjNotes("");
    setAdjustModalOpen(true);
  }

  async function handleSaveAdjustment(e: React.FormEvent) {
    e.preventDefault();
    setSavingAdjustment(true);
    setError(null);
    try {
      const res = await fetch("/api/inventory/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineId: adjMedicineId,
          batchId: adjBatchId,
          adjustmentType: adjType,
          quantity: Number.parseInt(adjQty || "0", 10),
          reason: adjReason,
          notes: adjNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to record adjustment.");
      setAdjustModalOpen(false);
      setNotice(`Adjustment ${data.adjustment?.adjustmentNumber ?? ""} recorded. New balance: ${data.adjustment?.balanceAfter}.`);
      reloadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to record adjustment.");
    } finally {
      setSavingAdjustment(false);
    }
  }

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: "overview", label: "Stock Overview", icon: <Boxes className="h-4 w-4" />, count: stockItems.length },
    { key: "suppliers", label: "Suppliers", icon: <Truck className="h-4 w-4" />, count: suppliers.length },
    { key: "purchases", label: "Purchases", icon: <ClipboardList className="h-4 w-4" />, count: purchases.length },
    { key: "batches", label: "Batches", icon: <PackagePlus className="h-4 w-4" />, count: batches.length },
    { key: "movements", label: "Movements", icon: <History className="h-4 w-4" />, count: movements.length },
    {
      key: "alerts",
      label: "Alerts & Reports",
      icon: <AlertTriangle className="h-4 w-4" />,
      count: alertStock.length + alertBatches.length,
    },
  ];

  const batchesForAdjMed = useMemo(
    () => (adjMedicineId ? batches.filter((b) => b.medicineId === adjMedicineId) : batches),
    [batches, adjMedicineId],
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Medicine Inventory
          </h1>
          <p className="text-sm text-slate-500">
            Track suppliers, purchases, batches, expiry dates, and stock movements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reloadAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => openAdjustmentModal()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Adjust Stock
          </button>
          <button
            type="button"
            onClick={openNewSupplier}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-white px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
          >
            <Plus className="h-4 w-4" />
            New Supplier
          </button>
          <button
            type="button"
            onClick={openNewPurchase}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            <ArrowDownToLine className="h-4 w-4" />
            New Purchase
          </button>
        </div>
      </div>

      {/* Notices & Errors */}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-600 hover:text-red-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-600 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Available Units
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
            {summary.totalAvailableUnits.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {summary.activeMedicines} active medicines
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Stock Valuation
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
            {formatInr(summary.totalPurchaseValuePaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Selling value: {formatInr(summary.totalSellingValuePaise)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Low / Out of Stock
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-700">
            {summary.lowStockCount + summary.outOfStockCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.outOfStockCount} out, {summary.lowStockCount} low
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Expiry Alerts
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-red-700">
            {summary.expiredBatchCount + summary.nearExpiryBatchCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.expiredBatchCount} expired, {summary.nearExpiryBatchCount} within 90d
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                    active ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading inventory data...
        </div>
      ) : (
        <>
          {/* Tab: Stock Overview */}
          {activeTab === "overview" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Search medicine, generic, or brand..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <select
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">All stock statuses</option>
                  <option value="IN_STOCK">In Stock</option>
                  <option value="LOW_STOCK">Low Stock</option>
                  <option value="OUT_OF_STOCK">Out of Stock</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Medicine</th>
                      <th className="px-3 py-2.5 text-right">Available</th>
                      <th className="px-3 py-2.5 text-right">Expired</th>
                      <th className="px-3 py-2.5 text-right">Min Level</th>
                      <th className="px-3 py-2.5">Earliest Expiry</th>
                      <th className="px-3 py-2.5 text-right">Avg Cost</th>
                      <th className="px-3 py-2.5 text-right">Selling Price</th>
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stockItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                          No medicines match your filters.
                        </td>
                      </tr>
                    ) : (
                      stockItems.map((item) => (
                        <tr key={item.medicineId} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">
                              {item.name}
                              {item.strength ? ` ${item.strength}` : ""}
                            </div>
                            <div className="text-xs text-slate-500">
                              {[item.genericName, item.form, item.category]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                            {item.availableQty}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {item.expiredQty}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {item.minimumStockLevel}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums text-slate-600">
                            {item.earliestExpiry || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {formatInr(item.avgPurchaseRatePaise)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">
                            {formatInr(item.currentSellingPricePaise)}
                          </td>
                          <td className="px-3 py-2.5">
                            <StockBadge status={item.stockStatus} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: Suppliers */}
          {activeTab === "suppliers" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                    placeholder="Search supplier, phone, or GSTIN..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <select
                  value={supplierStatus}
                  onChange={(e) => setSupplierStatus(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">All suppliers</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Supplier</th>
                      <th className="px-3 py-2.5">Contact</th>
                      <th className="px-3 py-2.5">GSTIN</th>
                      <th className="px-3 py-2.5 text-right">Purchases</th>
                      <th className="px-3 py-2.5 text-right">Total Value</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {suppliers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                          No suppliers added yet.
                        </td>
                      </tr>
                    ) : (
                      suppliers.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">{s.supplierName}</div>
                            <div className="text-xs text-slate-500">
                              {[s.city, s.state].filter(Boolean).join(", ") || "—"}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            <div>{s.contactPerson || "—"}</div>
                            <div className="text-xs text-slate-500">
                              {[s.mobileNumber, s.email].filter(Boolean).join(" · ") || "—"}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                            {s.gstin || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                            {s.purchaseCount}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">
                            {formatInr(s.totalPurchasedPaise)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                                s.isActive
                                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                  : "bg-slate-100 text-slate-600 ring-slate-200"
                              }`}
                            >
                              {s.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditSupplier(s)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleSupplier(s)}
                                className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {s.isActive ? "Deactivate" : "Activate"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: Purchases */}
          {activeTab === "purchases" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={purchaseFilter}
                  onChange={(e) => setPurchaseFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">All purchase statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="RECEIVED">Received</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                <p className="text-xs text-slate-500">
                  Draft purchases do not affect stock until confirmed.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Purchase #</th>
                      <th className="px-3 py-2.5">Supplier</th>
                      <th className="px-3 py-2.5">Invoice #</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5 text-right">Items</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchases.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                          No purchases recorded yet.
                        </td>
                      </tr>
                    ) : (
                      purchases.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono text-xs font-medium text-slate-900">
                            {p.purchaseNumber}
                          </td>
                          <td className="px-3 py-2.5 text-slate-800">{p.supplierName}</td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {p.supplierInvoiceNumber || "—"}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums text-slate-600">
                            {p.purchaseDate}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {p.itemCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                            {formatInr(p.grandTotalPaise)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                                p.status === "RECEIVED"
                                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                  : p.status === "DRAFT"
                                    ? "bg-amber-50 text-amber-800 ring-amber-200"
                                    : "bg-slate-100 text-slate-600 ring-slate-200"
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {p.status === "DRAFT" ? (
                              <button
                                type="button"
                                disabled={confirmingId === p.id}
                                onClick={() => handleConfirmPurchase(p)}
                                className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {confirmingId === p.id ? "Confirming..." : "Confirm & Receive"}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {p.paymentStatus}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: Batches */}
          {activeTab === "batches" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={batchSearch}
                    onChange={(e) => setBatchSearch(e.target.value)}
                    placeholder="Search medicine, batch #, or supplier..."
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <select
                  value={batchExpiry}
                  onChange={(e) => setBatchExpiry(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">All expiry buckets</option>
                  <option value="EXPIRED">Expired</option>
                  <option value="EXPIRING_30">Expiring &lt;= 30 days</option>
                  <option value="EXPIRING_60">Expiring &lt;= 60 days</option>
                  <option value="EXPIRING_90">Expiring &lt;= 90 days</option>
                  <option value="SAFE">Safe</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Medicine</th>
                      <th className="px-3 py-2.5">Batch #</th>
                      <th className="px-3 py-2.5">Supplier</th>
                      <th className="px-3 py-2.5">Expiry</th>
                      <th className="px-3 py-2.5 text-right">Received</th>
                      <th className="px-3 py-2.5 text-right">Available</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {batches.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                          No batches found.
                        </td>
                      </tr>
                    ) : (
                      batches.map((b) => (
                        <tr key={b.batchId} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            {b.medicineName}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                            {b.batchNumber}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{b.supplierName}</td>
                          <td className="px-3 py-2.5 tabular-nums text-slate-700">
                            {b.expiryDate}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                            {b.receivedQuantity}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                            {b.availableQuantity}
                          </td>
                          <td className="px-3 py-2.5">
                            <ExpiryBadge status={b.expiryStatus} />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => openAdjustmentModal(b)}
                              className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Adjust
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: Stock Movements */}
          {activeTab === "movements" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  placeholder="Search medicine, batch, or ref #..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Medicine / Batch</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5 text-right">In</th>
                      <th className="px-3 py-2.5 text-right">Out</th>
                      <th className="px-3 py-2.5 text-right">Balance</th>
                      <th className="px-3 py-2.5">Reference / Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {movements.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                          No stock movements recorded yet.
                        </td>
                      </tr>
                    ) : (
                      movements.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                            {new Date(m.createdAt).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">{m.medicineName}</div>
                            <div className="font-mono text-xs text-slate-500">{m.batchNumber}</div>
                          </td>
                          <td className="px-3 py-2.5 text-xs font-medium text-slate-700">
                            {m.movementType}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                            {m.quantityIn > 0 ? `+${m.quantityIn}` : "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-red-700">
                            {m.quantityOut > 0 ? `-${m.quantityOut}` : "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                            {m.balanceAfter}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">
                            <div className="font-mono text-slate-700">{m.referenceId || "—"}</div>
                            <div>{m.reason || ""}</div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab: Alerts & Reports */}
          {activeTab === "alerts" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-semibold text-slate-900">CSV Reports</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Download spreadsheet-ready snapshots directly from SQL Server.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[
                    { type: "stock", label: "Stock Report" },
                    { type: "expiry", label: "Expiry Alerts Report" },
                    { type: "valuation", label: "Valuation Report" },
                    { type: "purchases", label: "Purchases Report" },
                  ].map((r) => (
                    <a
                      key={r.type}
                      href={`/api/inventory/reports/${r.type}?format=csv`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4 text-teal-700" />
                      {r.label}
                    </a>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Low & Out-of-Stock Medicines ({alertStock.length})
                  </h2>
                  <div className="mt-3 divide-y divide-slate-100">
                    {alertStock.length === 0 ? (
                      <p className="py-4 text-sm text-slate-500">All medicines are adequately stocked.</p>
                    ) : (
                      alertStock.map((item) => (
                        <div key={item.medicineId} className="flex items-center justify-between py-2.5 text-sm">
                          <div>
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-500">
                              Available: {item.availableQty} · Min: {item.minimumStockLevel}
                            </div>
                          </div>
                          <StockBadge status={item.stockStatus} />
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Expired & Near-Expiry Batches ({alertBatches.length})
                  </h2>
                  <div className="mt-3 divide-y divide-slate-100">
                    {alertBatches.length === 0 ? (
                      <p className="py-4 text-sm text-slate-500">No batches expiring within 90 days.</p>
                    ) : (
                      alertBatches.map((b) => (
                        <div key={b.batchId} className="flex items-center justify-between py-2.5 text-sm">
                          <div>
                            <div className="font-medium text-slate-900">{b.medicineName}</div>
                            <div className="text-xs text-slate-500">
                              Batch {b.batchNumber} · Exp {b.expiryDate} · Qty {b.availableQuantity}
                            </div>
                          </div>
                          <ExpiryBadge status={b.expiryStatus} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Supplier Modal */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                {editingSupplier ? "Edit Supplier" : "New Supplier"}
              </h2>
              <button type="button" onClick={() => setSupplierModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400 hover:text-slate-700" />
              </button>
            </div>
            <form onSubmit={handleSaveSupplier} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Supplier Name *</label>
                <input
                  required
                  value={supForm.supplierName}
                  onChange={(e) => setSupForm({ ...supForm, supplierName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Contact Person</label>
                  <input
                    value={supForm.contactPerson}
                    onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Mobile Number</label>
                  <input
                    value={supForm.mobileNumber}
                    onChange={(e) => setSupForm({ ...supForm, mobileNumber: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={supForm.email}
                    onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">GSTIN</label>
                  <input
                    value={supForm.gstin}
                    onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value.toUpperCase() })}
                    placeholder="27ABCDE1234F1Z5"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">City</label>
                  <input
                    value={supForm.city}
                    onChange={(e) => setSupForm({ ...supForm, city: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">State</label>
                  <input
                    value={supForm.state}
                    onChange={(e) => setSupForm({ ...supForm, state: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSupplier}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingSupplier ? "Saving..." : "Save Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Purchase Draft Modal */}
      {purchaseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">New Medicine Purchase Draft</h2>
              <button type="button" onClick={() => setPurchaseModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400 hover:text-slate-700" />
              </button>
            </div>
            <form onSubmit={handleCreatePurchase} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-slate-700">Supplier *</label>
                  <select
                    required
                    value={purSupplierId}
                    onChange={(e) => setPurSupplierId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select supplier</option>
                    {activeSuppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.supplierName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Supplier Invoice #</label>
                  <input
                    value={purInvoiceNum}
                    onChange={(e) => setPurInvoiceNum(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Purchase Date *</label>
                  <input
                    type="date"
                    required
                    value={purDate}
                    onChange={(e) => setPurDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Batch Line Items
                  </h3>
                  <button
                    type="button"
                    onClick={() => setPurLines([...purLines, emptyLine(stockItems[0]?.medicineId ?? "")])}
                    className="inline-flex items-center gap-1 rounded border border-teal-600 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Line
                  </button>
                </div>

                {purLines.map((line, idx) => (
                  <div key={idx} className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-6">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-medium text-slate-600">Medicine *</label>
                      <select
                        required
                        value={line.medicineId}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, medicineId: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">Select medicine</option>
                        {stockItems.map((m) => (
                          <option key={m.medicineId} value={m.medicineId}>
                            {m.name} {m.strength ?? ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Batch # *</label>
                      <input
                        required
                        value={line.batchNumber}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, batchNumber: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Expiry *</label>
                      <input
                        type="date"
                        required
                        value={line.expiryDate}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, expiryDate: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Qty *</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={line.purchasedQuantity}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, purchasedQuantity: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Free Qty</label>
                      <input
                        type="number"
                        min={0}
                        value={line.freeQuantity}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, freeQuantity: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Buy Rate (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={line.purchaseRateRupees}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, purchaseRateRupees: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Sell Price (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={line.sellingPriceRupees}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, sellingPriceRupees: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">MRP (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={line.mrpRupees}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, mrpRupees: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Line Disc (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={line.discountRupees}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, discountRupees: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600">Tax %</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        value={line.taxRate}
                        onChange={(e) => {
                          const next = [...purLines];
                          next[idx] = { ...line, taxRate: e.target.value };
                          setPurLines(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex items-end justify-end">
                      {purLines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setPurLines(purLines.filter((_, i) => i !== idx))}
                          className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Payment Status</label>
                  <select
                    value={purPayStatus}
                    onChange={(e) => setPurPayStatus(e.target.value as "PENDING" | "PARTIAL" | "PAID")}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="PENDING">Pending</option>
                    <option value="PARTIAL">Partial</option>
                    <option value="PAID">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Invoice Discount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={purDiscountRupees}
                    onChange={(e) => setPurDiscountRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Other Charges (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={purOtherRupees}
                    onChange={(e) => setPurOtherRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 rounded-lg bg-slate-50 px-4 py-3 text-sm tabular-nums">
                <div className="text-slate-600">Subtotal: {formatInr(purchasePreview.subtotal)}</div>
                <div className="text-slate-600">Tax: {formatInr(purchasePreview.tax)}</div>
                <div className="text-base font-semibold text-slate-900">
                  Estimated Grand Total: {formatInr(purchasePreview.grandTotal)}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPurchaseModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPurchase || activeSuppliers.length === 0}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingPurchase ? "Saving..." : "Save Purchase Draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">Record Stock Adjustment</h2>
              <button type="button" onClick={() => setAdjustModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400 hover:text-slate-700" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjustment} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Medicine *</label>
                <select
                  required
                  value={adjMedicineId}
                  onChange={(e) => {
                    const nextMed = e.target.value;
                    setAdjMedicineId(nextMed);
                    const firstBatch = batches.find((b) => b.medicineId === nextMed);
                    setAdjBatchId(firstBatch?.batchId ?? "");
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select medicine</option>
                  {stockItems.map((m) => (
                    <option key={m.medicineId} value={m.medicineId}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Batch *</label>
                <select
                  required
                  value={adjBatchId}
                  onChange={(e) => setAdjBatchId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select batch</option>
                  {batchesForAdjMed.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.batchNumber} (Exp {b.expiryDate} · Avail {b.availableQuantity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Type *</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="STOCK_ADJUSTMENT_IN">Adjustment In (+)</option>
                    <option value="STOCK_ADJUSTMENT_OUT">Adjustment Out (-)</option>
                    <option value="EXPIRED_WRITE_OFF">Expired Write-off (-)</option>
                    <option value="DAMAGED_WRITE_OFF">Damaged Write-off (-)</option>
                    <option value="SUPPLIER_RETURN">Supplier Return (-)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Quantity *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={adjQty}
                    onChange={(e) => setAdjQty(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Reason *</label>
                <input
                  required
                  minLength={3}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="e.g. Physical stock count variance"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdjustment}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingAdjustment ? "Saving..." : "Apply Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
