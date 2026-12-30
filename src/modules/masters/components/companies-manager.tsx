"use client";

import { useCallback, useEffect, useState } from "react";
import type { CompanyRecord } from "@/types/phase2";

export function CompaniesManager() {
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [q, setQ] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [description, setDescription] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (activeOnly) sp.set("activeOnly", "true");
      const res = await fetch(`/api/companies?${sp.toString()}`);
      const json = (await res.json()) as { companies?: CompanyRecord[]; error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load companies.");
      setCompanies(json.companies ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load companies.");
    } finally {
      setLoading(false);
    }
  }, [q, activeOnly]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setCompanyName("");
    setDescription("");
    setContactNumber("");
    setAddress("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const url = editingId ? `/api/companies/${editingId}` : "/api/companies";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          description: description || undefined,
          contactNumber: contactNumber || undefined,
          address: address || undefined,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Save failed.");
      setMessage(editingId ? "Company updated." : "Company added.");
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(c: CompanyRecord) {
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/companies/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyName: c.companyName,
        description: c.description ?? undefined,
        contactNumber: c.contactNumber ?? undefined,
        address: c.address ?? undefined,
        isActive: !c.isActive,
      }),
    });
    const json = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Status update failed.");
    else {
      setMessage(`Company ${!c.isActive ? "activated" : "deactivated"}.`);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          {editingId ? "Edit Company" : "Add Medicine Company"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} placeholder="Contact number (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="flex gap-2">
          <button disabled={saving} type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
            {saving ? "Saving…" : editingId ? "Update Company" : "Add Company"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company name…" className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
          Active only
        </label>
      </div>

      {message && <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">Loading companies…</td></tr>
            ) : companies.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No companies found.</td></tr>
            ) : (
              companies.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{c.companyName}</p>
                    {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.contactNumber ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={c.isActive ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700" : "rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"}>
                      {c.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="space-x-2 px-4 py-3 text-right">
                    <button type="button" onClick={() => { setEditingId(c.id); setCompanyName(c.companyName); setDescription(c.description ?? ""); setContactNumber(c.contactNumber ?? ""); setAddress(c.address ?? ""); }} className="text-xs font-medium text-teal-700 hover:underline">
                      Edit
                    </button>
                    <button type="button" onClick={() => void toggleStatus(c)} className="text-xs font-medium text-slate-600 hover:underline">
                      {c.isActive ? "Deactivate" : "Activate"}
                    </button>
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
