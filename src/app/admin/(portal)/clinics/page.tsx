"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Copy, Plus, Search, X } from "lucide-react";

interface ClinicRow {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  registeredEmail: string;
  phone: string | null;
  city: string | null;
  status: string;
  planName: string | null;
  startDate: string | null;
  endDate: string | null;
  activeDevices: number;
  maxDevices: number;
}

interface PlanOption {
  planId: string;
  name: string;
  durationDays: number;
  pricePaise: number;
  maxDevices: number;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800",
  SCHEDULED: "bg-sky-100 text-sky-800",
  EXPIRED: "bg-rose-100 text-rose-800",
  SUSPENDED: "bg-slate-200 text-slate-800",
};

export default function AdminClinicsPage() {
  const [clinics, setClinics] = useState<ClinicRow[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [issuedKey, setIssuedKey] = useState<{ clinicName: string; activationKey: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    clinicName: "",
    doctorName: "",
    registeredEmail: "",
    doctorPassword: "",
    phone: "",
    city: "",
    state: "",
    planId: "",
    startDate: todayIso(),
    endDate: addDaysIso(365),
    maxDevices: "1",
  });

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("search", search.trim());
    if (statusFilter) qs.set("status", statusFilter);

    fetch(`/api/admin/clinics?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          clinics?: ClinicRow[];
          error?: { message?: string };
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Failed to load clinics.");
          setLoading(false);
          return;
        }
        setError(null);
        setClinics(json?.clinics ?? []);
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
  }, [search, statusFilter, refreshTick]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/plans", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { plans?: PlanOption[] } | null;
        if (!active || !res.ok) return;
        const list = json?.plans ?? [];
        setPlans(list);
        if (list.length > 0) {
          setForm((prev) =>
            prev.planId
              ? prev
              : {
                  ...prev,
                  planId: list[0]!.planId,
                  endDate: addDaysIso(list[0]!.durationDays),
                  maxDevices: String(list[0]!.maxDevices),
                },
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateClinic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const response = await fetch("/api/admin/clinics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicName: form.clinicName,
          doctorName: form.doctorName,
          registeredEmail: form.registeredEmail,
          doctorPassword: form.doctorPassword,
          phone: form.phone || null,
          city: form.city || null,
          state: form.state || null,
          planId: form.planId,
          startDate: form.startDate,
          endDate: form.endDate,
          maxDevices: Number(form.maxDevices) || 1,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        clinicName?: string;
        activationKey?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !data?.activationKey) {
        setCreateError(data?.error?.message ?? "Could not create clinic account.");
        return;
      }

      setIssuedKey({
        clinicName: data.clinicName ?? form.clinicName,
        activationKey: data.activationKey,
      });
      setCopied(false);
      setShowCreate(false);
      setForm((prev) => ({
        ...prev,
        clinicName: "",
        doctorName: "",
        registeredEmail: "",
        doctorPassword: "",
        phone: "",
        city: "",
        state: "",
      }));
      setRefreshTick((t) => t + 1);
    } catch {
      setCreateError("Network error while creating clinic.");
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyKey() {
    if (!issuedKey) return;
    try {
      await navigator.clipboard.writeText(issuedKey.activationKey);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Clinics</h1>
          <p className="text-sm text-slate-500">
            Provision new clinics, issue activation keys, and monitor subscription status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          New Clinic
        </button>
      </div>

      {issuedKey ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-900">
                Activation Key Issued for {issuedKey.clinicName}
              </p>
              <p className="text-xs text-amber-800">
                Copy this key now. For security, only a cryptographic hash is stored and this key
                will not be shown again.
              </p>
              <p className="mt-2 inline-block rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-mono text-base font-bold tracking-wider text-slate-900">
                {issuedKey.activationKey}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyKey}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Key"}
              </button>
              <button
                type="button"
                onClick={() => setIssuedKey(null)}
                className="rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clinic name, doctor, or email..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="EXPIRED">Expired</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Clinic</th>
              <th className="px-4 py-3">Doctor / Email</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3">Devices</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Loading clinics...
                </td>
              </tr>
            ) : clinics.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No clinics found.
                </td>
              </tr>
            ) : (
              clinics.map((clinic) => (
                <tr key={clinic.clinicId} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/clinics/${clinic.clinicId}`}
                      className="font-semibold text-teal-800 hover:underline"
                    >
                      {clinic.clinicName}
                    </Link>
                    {clinic.city ? <p className="text-xs text-slate-500">{clinic.city}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{clinic.doctorName}</p>
                    <p className="text-xs text-slate-500">{clinic.registeredEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{clinic.planName ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {clinic.endDate ? clinic.endDate.slice(0, 10) : "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {clinic.activeDevices} / {clinic.maxDevices}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[clinic.status] ?? "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {clinic.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Provision New Clinic</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError ? (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {createError}
              </div>
            ) : null}

            <form onSubmit={handleCreateClinic} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Clinic Name *</label>
                <input
                  required
                  value={form.clinicName}
                  onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Doctor Name *</label>
                  <input
                    required
                    value={form.doctorName}
                    onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Registered Email *</label>
                  <input
                    type="email"
                    required
                    value={form.registeredEmail}
                    onChange={(e) => setForm({ ...form, registeredEmail: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Initial Password *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.doctorPassword}
                    onChange={(e) => setForm({ ...form, doctorPassword: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">City</label>
                  <input
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
                  <input
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Plan *</label>
                  <select
                    required
                    value={form.planId}
                    onChange={(e) => {
                      const selected = plans.find((p) => p.planId === e.target.value);
                      setForm({
                        ...form,
                        planId: e.target.value,
                        endDate: selected ? addDaysIso(selected.durationDays) : form.endDate,
                        maxDevices: selected ? String(selected.maxDevices) : form.maxDevices,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  >
                    <option value="">Select plan</option>
                    {plans.map((p) => (
                      <option key={p.planId} value={p.planId}>
                        {p.name} ({p.durationDays}d)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Max Devices *</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={form.maxDevices}
                    onChange={(e) => setForm({ ...form, maxDevices: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">End Date *</label>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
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
                  {creating ? "Creating..." : "Create Clinic & Issue Key"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
