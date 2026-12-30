"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";

interface PlanRow {
  planId: string;
  name: string;
  durationDays: number;
  pricePaise: number;
  description: string | null;
  maxDevices: number;
  includedModules: string[];
  isActive: boolean;
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    durationDays: "365",
    priceRupees: "0",
    maxDevices: "1",
    description: "",
  });

  useEffect(() => {
    let active = true;
    fetch("/api/admin/plans", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          plans?: PlanRow[];
          error?: { message?: string };
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Failed to load subscription plans.");
          setLoading(false);
          return;
        }
        setPlans(json?.plans ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Could not reach the licensing API.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const pricePaise = Math.round((Number(form.priceRupees) || 0) * 100);
      const res = await fetch("/api/admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          durationDays: Number(form.durationDays),
          pricePaise,
          maxDevices: Number(form.maxDevices) || 1,
          description: form.description || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setCreateError(data?.error?.message ?? "Could not create plan.");
        return;
      }
      setShowCreate(false);
      setForm({ name: "", durationDays: "365", priceRupees: "0", maxDevices: "1", description: "" });
      setRefreshTick((t) => t + 1);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Subscription Plans
          </h1>
          <p className="text-sm text-slate-500">
            Configure durations, pricing, and device limits available for clinic provisioning.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          New Plan
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">Loading plans...</p>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No subscription plans configured yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.planId}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">{plan.name}</h2>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                  {plan.durationDays} days
                </span>
              </div>
              <p className="mb-3 text-2xl font-bold text-slate-900">
                ₹{(plan.pricePaise / 100).toLocaleString("en-IN")}
              </p>
              {plan.description ? (
                <p className="mb-3 text-xs text-slate-500">{plan.description}</p>
              ) : null}
              <p className="text-xs text-slate-600">
                Up to <strong>{plan.maxDevices}</strong> activated device(s)
              </p>
            </div>
          ))}
        </div>
      )}

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Create Subscription Plan</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {createError}
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Plan Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Annual Standard"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Days *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.durationDays}
                  onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={form.priceRupees}
                  onChange={(e) => setForm({ ...form, priceRupees: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Devices *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.maxDevices}
                  onChange={(e) => setForm({ ...form, maxDevices: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {creating ? "Creating..." : "Create Plan"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
