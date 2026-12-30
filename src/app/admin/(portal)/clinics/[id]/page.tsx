"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, Copy, KeyRound, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";

interface ClinicDetailPayload {
  clinic: {
    clinicId: string;
    clinicName: string;
    doctorName: string;
    registeredEmail: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pinCode: string | null;
    status: string;
    createdAt: string;
  };
  subscription: {
    subscriptionId: string;
    planId: string;
    planName: string;
    startDate: string;
    endDate: string;
    maxDevices: number;
    status: string;
    suspensionReason: string | null;
  } | null;
  licenseKeys: Array<{
    licenseKeyId: string;
    keyPrefix: string;
    status: string;
    createdAt: string;
    revokedAt: string | null;
  }>;
  devices: Array<{
    deviceActivationId: string;
    deviceId: string;
    deviceLabel: string | null;
    appVersion: string | null;
    activatedAt: string;
    lastVerifiedAt: string | null;
    revokedAt: string | null;
  }>;
  renewals: Array<{
    renewalId: string;
    planName: string;
    previousEndDate: string | null;
    newStartDate: string;
    newEndDate: string;
    notes: string | null;
    createdAt: string;
  }>;
  verifications: Array<{
    verificationId: string;
    deviceId: string;
    outcome: string;
    reason: string | null;
    verifiedAt: string;
  }>;
}

interface PlanOption {
  planId: string;
  name: string;
  durationDays: number;
  maxDevices: number;
}

export default function AdminClinicDetailPage() {
  const params = useParams<{ id: string }>();
  const clinicId = params.id;

  const [detail, setDetail] = useState<ClinicDetailPayload | null>(null);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [showRenew, setShowRenew] = useState(false);
  const [renewForm, setRenewForm] = useState(() => ({
    planId: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
    maxDevices: "",
    notes: "",
  }));

  const [showSuspend, setShowSuspend] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/clinics/${clinicId}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as ClinicDetailPayload & {
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Could not load clinic details.");
          return;
        }
        setError(null);
        setDetail(json);
        if (json.subscription) {
          setRenewForm((prev) => ({
            ...prev,
            planId: prev.planId || json.subscription!.planId,
            maxDevices: prev.maxDevices || String(json.subscription!.maxDevices),
          }));
        }
      })
      .catch(() => {
        if (active) setError("Could not reach the licensing API.");
      });
    return () => {
      active = false;
    };
  }, [clinicId, refreshTick]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/plans", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { plans?: PlanOption[] } | null;
        if (active && res.ok) setPlans(json?.plans ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function handleRenew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/clinics/${clinicId}/renew`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: renewForm.planId,
          startDate: renewForm.startDate,
          endDate: renewForm.endDate,
          maxDevices: renewForm.maxDevices ? Number(renewForm.maxDevices) : undefined,
          notes: renewForm.notes || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Failed to renew subscription.");
        return;
      }
      setShowRenew(false);
      setRenewForm((p) => ({ ...p, notes: "" }));
      setRefreshTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  }

  async function handleSuspend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/clinics/${clinicId}/suspend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: suspendReason }),
      });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Failed to suspend clinic.");
        return;
      }
      setShowSuspend(false);
      setSuspendReason("");
      setRefreshTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  }

  async function handleReactivate() {
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/clinics/${clinicId}/reactivate`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Failed to reactivate clinic.");
        return;
      }
      setRefreshTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateKey() {
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/clinics/${clinicId}/keys`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as {
        activationKey?: string;
        error?: { message?: string };
      } | null;
      if (!res.ok || !data?.activationKey) {
        setActionError(data?.error?.message ?? "Failed to regenerate activation key.");
        return;
      }
      setNewKey(data.activationKey);
      setCopied(false);
      setRefreshTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeDevice(deviceActivationId: string) {
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/devices/${deviceActivationId}/revoke`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setActionError(data?.error?.message ?? "Failed to revoke device.");
        return;
      }
      setRefreshTick((t) => t + 1);
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/admin/clinics" className="inline-flex items-center gap-1.5 text-sm text-teal-700 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to Clinics
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  if (!detail) {
    return <p className="text-sm text-slate-500">Loading clinic details...</p>;
  }

  const { clinic, subscription, licenseKeys, devices, renewals, verifications } = detail;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/clinics" className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Clinics
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{clinic.clinicName}</h1>
          <p className="text-sm text-slate-500">
            {clinic.doctorName} • {clinic.registeredEmail}
            {clinic.city ? ` • ${clinic.city}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setShowRenew(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Renew
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleRegenerateKey}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Regenerate Key
          </button>
          {clinic.status === "SUSPENDED" ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleReactivate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Reactivate
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowSuspend(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
            >
              <ShieldOff className="h-3.5 w-3.5" />
              Suspend
            </button>
          )}
        </div>
      </div>

      {actionError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          {actionError}
        </div>
      ) : null}

      {newKey ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-900">New Activation Key Generated</p>
              <p className="text-xs text-amber-800">
                Previous active keys were revoked. Copy this new key now — it will not be displayed again.
              </p>
              <p className="mt-2 inline-block rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-mono text-base font-bold tracking-wider text-slate-900">
                {newKey}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(newKey).catch(() => undefined);
                setCopied(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Current Subscription</h2>
          {subscription ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Plan</dt>
                <dd className="font-medium text-slate-900">{subscription.planName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Status</dt>
                <dd className="font-semibold text-slate-900">{subscription.status}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Start Date</dt>
                <dd className="text-slate-900">{subscription.startDate.slice(0, 10)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">End Date</dt>
                <dd className="text-slate-900">{subscription.endDate.slice(0, 10)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Max Devices</dt>
                <dd className="text-slate-900">{subscription.maxDevices}</dd>
              </div>
              {subscription.suspensionReason ? (
                <div className="col-span-2">
                  <dt className="text-xs text-rose-600">Suspension Reason</dt>
                  <dd className="text-rose-700">{subscription.suspensionReason}</dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="text-sm text-slate-500">No subscription found.</p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Activation Keys (Hashed)</h2>
          <div className="divide-y divide-slate-100 text-sm">
            {licenseKeys.map((k) => (
              <div key={k.licenseKeyId} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-mono font-medium text-slate-900">{k.keyPrefix}</p>
                  <p className="text-xs text-slate-500">Issued {k.createdAt.slice(0, 10)}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {k.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Activated Devices</h2>
        {devices.length === 0 ? (
          <p className="text-sm text-slate-500">No devices have activated this license yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-slate-100 text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Device</th>
                  <th className="py-2 pr-3">Activated</th>
                  <th className="py-2 pr-3">Last Verified</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devices.map((d) => (
                  <tr key={d.deviceActivationId}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900">{d.deviceLabel || "Unnamed PC"}</p>
                      <p className="font-mono text-xs text-slate-400">{d.deviceId.slice(0, 16)}...</p>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{d.activatedAt.slice(0, 10)}</td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      {d.lastVerifiedAt ? d.lastVerifiedAt.slice(0, 10) : "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      {d.revokedAt ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">
                          Revoked
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {!d.revokedAt ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRevokeDevice(d.deviceActivationId)}
                          className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Revoke
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Renewal History</h2>
          {renewals.length === 0 ? (
            <p className="text-sm text-slate-500">No renewals recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {renewals.map((r) => (
                <div key={r.renewalId} className="py-2.5">
                  <p className="font-medium text-slate-900">
                    {r.planName}: {r.newStartDate.slice(0, 10)} → {r.newEndDate.slice(0, 10)}
                  </p>
                  {r.notes ? <p className="text-xs text-slate-500">{r.notes}</p> : null}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Recent Verifications</h2>
          {verifications.length === 0 ? (
            <p className="text-sm text-slate-500">No verification checks logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {verifications.map((v) => (
                <div key={v.verificationId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-slate-900">{v.outcome}</p>
                    <p className="text-xs text-slate-500">
                      {v.deviceId.slice(0, 12)}...{v.reason ? ` • ${v.reason}` : ""}
                    </p>
                  </div>
                  <span className="text-xs text-slate-400">{v.verifiedAt.slice(0, 10)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {showRenew ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleRenew}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-900">Renew Subscription</h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Plan</label>
              <select
                required
                value={renewForm.planId}
                onChange={(e) => setRenewForm({ ...renewForm, planId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.planId} value={p.planId}>
                    {p.name} ({p.durationDays}d)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Start Date</label>
                <input
                  type="date"
                  required
                  value={renewForm.startDate}
                  onChange={(e) => setRenewForm({ ...renewForm, startDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">End Date</label>
                <input
                  type="date"
                  required
                  value={renewForm.endDate}
                  onChange={(e) => setRenewForm({ ...renewForm, endDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
              <input
                value={renewForm.notes}
                onChange={(e) => setRenewForm({ ...renewForm, notes: e.target.value })}
                placeholder="Payment reference or note"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRenew(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                Save Renewal
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {showSuspend ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleSuspend}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-900">Suspend Clinic</h2>
            <p className="text-xs text-slate-500">
              Suspending blocks license verification for this clinic. Local patient records on the
              clinic computer are never deleted.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reason *</label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSuspend(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
              >
                Confirm Suspension
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
