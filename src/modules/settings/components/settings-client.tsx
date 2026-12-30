"use client";

import { useEffect, useState } from "react";
import { Building2, Clock, Pill, Receipt, Save, Users } from "lucide-react";

type TabKey = "clinic" | "opd" | "inventory" | "billing" | "users";

interface ClinicSettings {
  clinicName: string;
  doctorName: string;
  doctorQualifications: string;
  registrationNo: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
  openingHours: string;
  workingDays: string;
  dateFormat: string;
  timeFormat: "12h" | "24h";
  defaultLanguage: "en" | "hi" | "mr";
  tokenPrefix: string;
  dailyTokenResetEnabled: boolean;
  allowWalkIns: boolean;
  defaultConsultationFeePaise: number;
  followUpFeePaise: number;
  followUpValidityDays: number;
  prescriptionFooter: string;
  receiptFooter: string;
  defaultLowStockThreshold: number;
  expiryAlertDays: number;
  defaultMedicineUnit: string;
  discountEnabled: boolean;
  maxDiscountPercent: number;
  taxEnabled: boolean;
  defaultTaxPercent: number;
  extendedSchemaAvailable: boolean;
}

interface ClinicUserRow {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roles: string[];
}

export function SettingsClient() {
  const [tab, setTab] = useState<TabKey>("clinic");
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [users, setUsers] = useState<ClinicUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/settings");
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message ?? "Failed to load settings.");
        if (active) setSettings(data.settings);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Failed to load settings.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== "users") return;
    fetch("/api/settings/users")
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (ok) setUsers(d.users ?? []);
        else setError(d?.error?.message ?? "Access denied for user management.");
      })
      .catch(() => setError("Unable to load clinic users."));
  }, [tab]);

  async function saveSection(section: "clinic" | "opd" | "inventory" | "billing", values: Record<string, unknown>) {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, values }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Failed to save settings.");
      setSettings(data.settings);
      setMessage("Settings saved successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleUserActive(userId: string, nextActive: boolean) {
    setMessage(null);
    setError(null);
    const res = await fetch(`/api/settings/users/${userId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: nextActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not update user status.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, active: nextActive } : u)));
    setMessage("User status updated.");
  }

  if (loading) {
    return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading clinic settings…</div>;
  }

  if (!settings) {
    return <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error ?? "Unable to load settings."}</div>;
  }

  const tabs: Array<{ key: TabKey; label: string; Icon: typeof Building2 }> = [
    { key: "clinic", label: "Clinic Profile", Icon: Building2 },
    { key: "opd", label: "OPD & Tokens", Icon: Clock },
    { key: "inventory", label: "Inventory", Icon: Pill },
    { key: "billing", label: "Billing & Receipts", Icon: Receipt },
    { key: "users", label: "Users & Access", Icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">Configure clinic profile, OPD preferences, inventory thresholds, billing rules, and staff access.</p>
      </div>

      {!settings.extendedSchemaAvailable && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Showing core clinic settings with defaults. Apply Migration 012 after backing up <code>ClinicManagement</code> to persist extended preferences.
        </div>
      )}

      {message && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{message}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setMessage(null);
              setError(null);
            }}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
              tab === key ? "bg-teal-700 text-white" : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {tab === "clinic" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSection("clinic", {
              clinicName: settings.clinicName,
              doctorName: settings.doctorName,
              doctorQualifications: settings.doctorQualifications,
              registrationNo: settings.registrationNo,
              address: settings.address,
              phone: settings.phone,
              email: settings.email,
              logoUrl: settings.logoUrl,
              openingHours: settings.openingHours,
              workingDays: settings.workingDays,
              dateFormat: settings.dateFormat,
              timeFormat: settings.timeFormat,
              defaultLanguage: settings.defaultLanguage,
              prescriptionFooter: settings.prescriptionFooter,
            });
          }}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2"
        >
          <label className="text-sm font-medium text-slate-700">Clinic Name
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.clinicName} onChange={(e) => setSettings({ ...settings, clinicName: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Doctor Name
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.doctorName} onChange={(e) => setSettings({ ...settings, doctorName: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Qualifications
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.doctorQualifications} onChange={(e) => setSettings({ ...settings, doctorQualifications: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Registration No.
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.registrationNo} onChange={(e) => setSettings({ ...settings, registrationNo: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Phone
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Email
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700 md:col-span-2">Address
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Opening Hours
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.openingHours} onChange={(e) => setSettings({ ...settings, openingHours: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Working Days
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.workingDays} onChange={(e) => setSettings({ ...settings, workingDays: e.target.value })} />
          </label>
          <div className="md:col-span-2">
            <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
              <Save size={16} /> Save Clinic Settings
            </button>
          </div>
        </form>
      )}

      {tab === "opd" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSection("opd", {
              tokenPrefix: settings.tokenPrefix,
              dailyTokenResetEnabled: settings.dailyTokenResetEnabled,
              allowWalkIns: settings.allowWalkIns,
              defaultConsultationFeePaise: settings.defaultConsultationFeePaise,
              followUpFeePaise: settings.followUpFeePaise,
              followUpValidityDays: settings.followUpValidityDays,
            });
          }}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2"
        >
          <label className="text-sm font-medium text-slate-700">Token Prefix
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.tokenPrefix} onChange={(e) => setSettings({ ...settings, tokenPrefix: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Default Consultation Fee (Paise)
            <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.defaultConsultationFeePaise} onChange={(e) => setSettings({ ...settings, defaultConsultationFeePaise: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Follow-up Fee (Paise)
            <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.followUpFeePaise} onChange={(e) => setSettings({ ...settings, followUpFeePaise: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Follow-up Validity (Days)
            <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.followUpValidityDays} onChange={(e) => setSettings({ ...settings, followUpValidityDays: Number(e.target.value) })} />
          </label>
          <div className="md:col-span-2">
            <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
              <Save size={16} /> Save OPD Settings
            </button>
          </div>
        </form>
      )}

      {tab === "inventory" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSection("inventory", {
              defaultLowStockThreshold: settings.defaultLowStockThreshold,
              expiryAlertDays: settings.expiryAlertDays,
              defaultMedicineUnit: settings.defaultMedicineUnit,
            });
          }}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-3"
        >
          <label className="text-sm font-medium text-slate-700">Low-Stock Threshold
            <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.defaultLowStockThreshold} onChange={(e) => setSettings({ ...settings, defaultLowStockThreshold: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Expiry Alert (Days)
            <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.expiryAlertDays} onChange={(e) => setSettings({ ...settings, expiryAlertDays: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Default Unit
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.defaultMedicineUnit} onChange={(e) => setSettings({ ...settings, defaultMedicineUnit: e.target.value })} />
          </label>
          <div className="md:col-span-3">
            <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
              <Save size={16} /> Save Inventory Settings
            </button>
          </div>
        </form>
      )}

      {tab === "billing" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSection("billing", {
              receiptFooter: settings.receiptFooter,
              discountEnabled: settings.discountEnabled,
              maxDiscountPercent: settings.maxDiscountPercent,
              taxEnabled: settings.taxEnabled,
              defaultTaxPercent: settings.defaultTaxPercent,
            });
          }}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2"
        >
          <label className="text-sm font-medium text-slate-700 md:col-span-2">Receipt Footer
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.receiptFooter} onChange={(e) => setSettings({ ...settings, receiptFooter: e.target.value })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Max Discount (%)
            <input type="number" step="0.01" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.maxDiscountPercent} onChange={(e) => setSettings({ ...settings, maxDiscountPercent: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-medium text-slate-700">Default Tax (%)
            <input type="number" step="0.01" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={settings.defaultTaxPercent} onChange={(e) => setSettings({ ...settings, defaultTaxPercent: Number(e.target.value) })} />
          </label>
          <div className="md:col-span-2">
            <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
              <Save size={16} /> Save Billing Settings
            </button>
          </div>
        </form>
      )}

      {tab === "users" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Roles</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No users available.</td></tr>
              ) : users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3 text-slate-600">{u.roles.join(", ") || "None"}</td>
                  <td className="px-4 py-3">{u.active ? "Active" : "Deactivated"}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u.id, !u.active)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {u.active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
