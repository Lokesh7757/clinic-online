"use client";

import { useCallback, useEffect, useState } from "react";
import type { IpdBedRecord, IpdWardRecord, WardType } from "@/modules/ipd/types";

export function WardsBedsClient({ mode }: { mode: "wards" | "beds" }) {
  const [wards, setWards] = useState<IpdWardRecord[]>([]);
  const [beds, setBeds] = useState<IpdBedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [wardName, setWardName] = useState("");
  const [wardType, setWardType] = useState<WardType>("GENERAL");
  const [defaultBedRate, setDefaultBedRate] = useState("1000");

  const [bedWardId, setBedWardId] = useState("");
  const [bedNumber, setBedNumber] = useState("");
  const [bedRate, setBedRate] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wRes, bRes] = await Promise.all([
        fetch("/api/ipd/wards"),
        fetch("/api/ipd/beds"),
      ]);
      const wJson = (await wRes.json()) as { wards?: IpdWardRecord[]; error?: { message?: string } };
      const bJson = (await bRes.json()) as { beds?: IpdBedRecord[]; error?: { message?: string } };
      if (!wRes.ok) throw new Error(wJson.error?.message ?? "Failed to load wards.");
      if (!bRes.ok) throw new Error(bJson.error?.message ?? "Failed to load beds.");
      setWards(wJson.wards ?? []);
      setBeds(bJson.beds ?? []);
      if (!bedWardId && wJson.wards?.[0]?.id) {
        setBedWardId(wJson.wards[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ward/bed data.");
    } finally {
      setLoading(false);
    }
  }, [bedWardId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function handleCreateWard(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/ipd/wards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wardName,
          wardType,
          defaultBedRate: Number(defaultBedRate || 0),
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to create ward.");
      setWardName("");
      setMessage("Ward created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create ward.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateBed(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/ipd/beds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wardId: bedWardId,
          bedNumber,
          dailyRate: bedRate.trim() ? Number(bedRate) : null,
          status: "AVAILABLE",
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to create bed.");
      setBedNumber("");
      setBedRate("");
      setMessage("Bed added.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create bed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {mode === "wards" ? (
        <form onSubmit={handleCreateWard} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
          <input
            required
            value={wardName}
            onChange={(e) => setWardName(e.target.value)}
            placeholder="Ward name (e.g. General Ward A)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <select
            value={wardType}
            onChange={(e) => setWardType(e.target.value as WardType)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="GENERAL">General</option>
            <option value="SEMI_PRIVATE">Semi-Private</option>
            <option value="PRIVATE">Private</option>
            <option value="ICU">ICU</option>
            <option value="OBSERVATION">Observation</option>
            <option value="ISOLATION">Isolation</option>
          </select>
          <input
            type="number"
            min="0"
            value={defaultBedRate}
            onChange={(e) => setDefaultBedRate(e.target.value)}
            placeholder="Daily rate (INR)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 sm:col-span-4 sm:justify-self-end"
          >
            {saving ? "Saving…" : "Add Ward"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleCreateBed} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
          <select
            required
            value={bedWardId}
            onChange={(e) => setBedWardId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select ward…</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>{w.wardName}</option>
            ))}
          </select>
          <input
            required
            value={bedNumber}
            onChange={(e) => setBedNumber(e.target.value)}
            placeholder="Bed number (e.g. G-01)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min="0"
            value={bedRate}
            onChange={(e) => setBedRate(e.target.value)}
            placeholder="Custom rate (optional)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving || !bedWardId}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {saving ? "Adding…" : "Add Bed"}
          </button>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Loading…
        </div>
      ) : mode === "wards" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Ward</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Default Rate</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {wards.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No wards configured yet.</td></tr>
              ) : (
                wards.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{w.wardName}</td>
                    <td className="px-4 py-3 text-slate-600">{w.wardType}</td>
                    <td className="px-4 py-3 text-right text-slate-800">₹{w.defaultBedRate.toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        {w.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {beds.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No beds configured yet.
            </div>
          ) : (
            beds.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-base font-bold text-slate-900">{b.bedNumber}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      b.status === "AVAILABLE"
                        ? "bg-emerald-100 text-emerald-800"
                        : b.status === "OCCUPIED"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {b.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{b.wardName ?? b.wardId}</p>
                {b.dailyRate !== null && (
                  <p className="mt-1 text-xs text-slate-600">₹{b.dailyRate.toFixed(2)} / day</p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
