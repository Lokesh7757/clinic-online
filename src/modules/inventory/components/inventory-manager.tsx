"use client";

import { useCallback, useEffect, useState } from "react";
import { MedicineSelect, type MedicineOption } from "@/modules/medicines/components/medicine-select";
import type { StockBatchRecord } from "@/types/phase2";

export function InventoryManager() {
  const [batches, setBatches] = useState<StockBatchRecord[]>([]);
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [pickedMed, setPickedMed] = useState<MedicineOption | null>(null);
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [initialQuantity, setInitialQuantity] = useState("");
  const [supplier, setSupplier] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/inventory/batches?expiryFilter=${expiryFilter}`);
    const json = (await res.json()) as { batches?: StockBatchRecord[]; error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Failed to load stock.");
    else setBatches(json.batches ?? []);
    setLoading(false);
  }, [expiryFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function addBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!pickedMed) {
      setError("Select a medicine.");
      return;
    }
    setError(null);
    setMessage(null);
    const res = await fetch("/api/inventory/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        medicineId: pickedMed.id,
        batchNumber,
        expiryDate,
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        initialQuantity: Number(initialQuantity),
        supplier: supplier || undefined,
      }),
    });
    const json = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Failed to add batch.");
    else {
      setMessage("Stock batch added.");
      setBatchNumber("");
      setExpiryDate("");
      setPurchasePrice("");
      setSellingPrice("");
      setInitialQuantity("");
      setSupplier("");
      await load();
    }
  }

  async function adjustBatch(batchId: string) {
    const qty = window.prompt("Enter quantity to deduct (adjustment out):");
    if (!qty || Number(qty) <= 0) return;
    const reason = window.prompt("Enter adjustment reason (min 3 chars):");
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch("/api/inventory/adjust", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ batchId, movementType: "ADJUSTMENT_OUT", quantity: Number(qty), reason: reason.trim() }),
    });
    const json = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Adjustment failed.");
    else {
      setMessage("Stock adjusted.");
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={addBatch} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Add Stock Batch</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <MedicineSelect value={pickedMed?.id ?? ""} onSelect={setPickedMed} />
          </div>
          <input required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="Batch number *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="number" step="0.01" min="0" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} placeholder="Purchase price (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="number" step="0.01" min="0" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} placeholder="Selling price (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="number" step="1" min="1" value={initialQuantity} onChange={(e) => setInitialQuantity(e.target.value)} placeholder="Quantity *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
        </div>
        <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">Add Batch</button>
      </form>

      <select value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
        <option value="all">All batches</option>
        <option value="low_stock">Low stock</option>
        <option value="near_expiry">Near expiry (30 days)</option>
        <option value="expired">Expired</option>
      </select>

      {message && <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Medicine / Batch</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3">Available</th>
              <th className="px-4 py-3">Sell Price</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Loading stock…</td></tr>
            ) : batches.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No batches found.</td></tr>
            ) : (
              batches.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3"><p className="font-medium">{b.medicineName ?? b.medicineId}</p><p className="text-xs text-slate-500">Batch: {b.batchNumber}</p></td>
                  <td className="px-4 py-3 text-slate-600">{b.expiryDate}</td>
                  <td className="px-4 py-3 font-medium">{b.availableQuantity}</td>
                  <td className="px-4 py-3">₹{b.sellingPrice.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => void adjustBatch(b.id)} className="text-xs font-medium text-teal-700 hover:underline">Adjust</button>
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
