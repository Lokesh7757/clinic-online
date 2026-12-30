"use client";

import { useCallback, useEffect, useState } from "react";
import type { StockMovementRecord, StockMovementType } from "@/types/phase2";

export function StockMovementsClient() {
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/inventory/movements");
      const json = (await res.json()) as {
        movements?: StockMovementRecord[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load stock movements.");
      setMovements(json.movements ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stock movements.");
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

  const filtered = movements.filter((m) => {
    if (typeFilter !== "ALL" && m.movementType !== (typeFilter as StockMovementType)) return false;
    if (search.trim()) {
      const needle = search.trim().toLowerCase();
      const hay = `${m.medicineName ?? ""} ${m.batchNumber ?? ""} ${m.reason}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search medicine, batch, or reason…"
          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        >
          <option value="ALL">All Movements</option>
          <option value="RECEIPT">Receipt</option>
          <option value="DISPENSE">Dispense</option>
          <option value="ADJUSTMENT">Adjustment</option>
          <option value="WRITE_OFF">Write-off</option>
          <option value="RETURN">Return</option>
        </select>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Batch</th>
              <th className="px-4 py-3 text-right">Qty Delta</th>
              <th className="px-4 py-3">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Loading stock movements…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No stock movements found.
                </td>
              </tr>
            ) : (
              filtered.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {new Date(m.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {m.movementType}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {m.medicineName ?? m.medicineId}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{m.batchNumber ?? m.batchId}</td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      m.quantityDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{m.reason}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
