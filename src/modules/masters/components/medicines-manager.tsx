"use client";

import { useCallback, useEffect, useState } from "react";
import type { CompanyRecord, DosageForm, MedicineRecord } from "@/types/phase2";

const DOSAGE_FORMS: DosageForm[] = ["TABLET", "CAPSULE", "SYRUP", "INJECTION", "DROPS", "CREAM", "OINTMENT", "POWDER", "OTHER"];

export function MedicinesManager() {
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [q, setQ] = useState("");
  const [filterCompany, setFilterCompany] = useState("");
  const [filterForm, setFilterForm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState("");
  const [medicineName, setMedicineName] = useState("");
  const [genericName, setGenericName] = useState("");
  const [strength, setStrength] = useState("");
  const [dosageForm, setDosageForm] = useState<DosageForm>("TABLET");
  const [lowStockThreshold, setLowStockThreshold] = useState("10");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCompanies = useCallback(async () => {
    const res = await fetch("/api/companies");
    if (res.ok) {
      const json = (await res.json()) as { companies?: CompanyRecord[] };
      setCompanies(json.companies ?? []);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (filterCompany) sp.set("companyId", filterCompany);
      if (filterForm) sp.set("dosageForm", filterForm);
      const res = await fetch(`/api/medicines?${sp.toString()}`);
      const json = (await res.json()) as { medicines?: MedicineRecord[]; error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load medicines.");
      setMedicines(json.medicines ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load medicines.");
    } finally {
      setLoading(false);
    }
  }, [q, filterCompany, filterForm]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCompanies();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCompanies]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setCompanyId("");
    setMedicineName("");
    setGenericName("");
    setStrength("");
    setDosageForm("TABLET");
    setLowStockThreshold("10");
    setDescription("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const url = editingId ? `/api/medicines/${editingId}` : "/api/medicines";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          medicineName,
          genericName: genericName || undefined,
          strength: strength || undefined,
          dosageForm,
          description: description || undefined,
          lowStockThreshold: Number(lowStockThreshold || 10),
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Save failed.");
      setMessage(editingId ? "Medicine updated." : "Medicine added.");
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(m: MedicineRecord) {
    const res = await fetch(`/api/medicines/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId: m.companyId,
        medicineName: m.medicineName,
        genericName: m.genericName ?? undefined,
        strength: m.strength ?? undefined,
        dosageForm: m.dosageForm,
        description: m.description ?? undefined,
        lowStockThreshold: m.lowStockThreshold,
        isActive: !m.isActive,
      }),
    });
    if (res.ok) {
      setMessage(`Medicine ${!m.isActive ? "activated" : "deactivated"}.`);
      await load();
    } else {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Status update failed.");
    }
  }

  const activeCompanies = companies.filter((c) => c.isActive || c.id === companyId);

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          {editingId ? "Edit Medicine" : "Add Medicine"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select required value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Select active company *</option>
            {activeCompanies.map((c) => (
              <option key={c.id} value={c.id}>{c.companyName}{c.isActive ? "" : " (Inactive)"}</option>
            ))}
          </select>
          <input required value={medicineName} onChange={(e) => setMedicineName(e.target.value)} placeholder="Medicine name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="Generic name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="Strength (e.g. 500 mg)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={dosageForm} onChange={(e) => setDosageForm(e.target.value as DosageForm)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            {DOSAGE_FORMS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <input type="number" min={0} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} placeholder="Low-stock threshold" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-3" />
        </div>
        <div className="flex gap-2">
          <button disabled={saving} type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
            {saving ? "Saving…" : editingId ? "Update Medicine" : "Add Medicine"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search medicine or generic…" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        <select value={filterCompany} onChange={(e) => setFilterCompany(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">All companies</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
        </select>
        <select value={filterForm} onChange={(e) => setFilterForm(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">All dosage forms</option>
          {DOSAGE_FORMS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>

      {message && <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Form / Strength</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Loading medicines…</td></tr>
            ) : medicines.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No medicines found.</td></tr>
            ) : (
              medicines.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{m.medicineName}</p>
                    {m.genericName && <p className="text-xs text-slate-500">{m.genericName}</p>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{m.companyName ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{m.dosageForm}{m.strength ? ` · ${m.strength}` : ""}</td>
                  <td className="px-4 py-3">
                    <span className={m.isActive ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700" : "rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"}>
                      {m.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="space-x-2 px-4 py-3 text-right">
                    <button type="button" onClick={() => { setEditingId(m.id); setCompanyId(m.companyId); setMedicineName(m.medicineName); setGenericName(m.genericName ?? ""); setStrength(m.strength ?? ""); setDosageForm(m.dosageForm); setLowStockThreshold(String(m.lowStockThreshold)); setDescription(m.description ?? ""); }} className="text-xs font-medium text-teal-700 hover:underline">Edit</button>
                    <button type="button" onClick={() => void toggleStatus(m)} className="text-xs font-medium text-slate-600 hover:underline">{m.isActive ? "Deactivate" : "Activate"}</button>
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
