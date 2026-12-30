"use client";

import { useCallback, useEffect, useState } from "react";

interface ClinicalItem {
  id: string;
  name: string;
  code?: string | null;
  description: string | null;
  isActive: boolean;
}

export function ClinicalMasterManager({
  kind,
}: {
  kind: "diseases" | "symptoms";
}) {
  const isDisease = kind === "diseases";
  const [items, setItems] = useState<ClinicalItem[]>([]);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/${kind}${sp}`);
      const json = (await res.json()) as {
        diseases?: Array<{ id: string; diseaseName: string; code: string | null; description: string | null; isActive: boolean }>;
        symptoms?: Array<{ id: string; symptomName: string; description: string | null; isActive: boolean }>;
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(json.error?.message ?? `Failed to load ${kind}.`);
      if (isDisease) {
        setItems((json.diseases ?? []).map((d) => ({ id: d.id, name: d.diseaseName, code: d.code, description: d.description, isActive: d.isActive })));
      } else {
        setItems((json.symptoms ?? []).map((s) => ({ id: s.id, name: s.symptomName, description: s.description, isActive: s.isActive })));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to load ${kind}.`);
    } finally {
      setLoading(false);
    }
  }, [kind, isDisease, q]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const payload = isDisease
        ? { diseaseName: name, code: code || undefined, description: description || undefined }
        : { symptomName: name, description: description || undefined };
      const res = await fetch(`/api/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Save failed.");
      setName("");
      setCode("");
      setDescription("");
      setMessage(`Added ${isDisease ? "disease" : "symptom"}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: ClinicalItem) {
    const res = await fetch(`/api/${kind}/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    if (res.ok) await load();
    else {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Update failed.");
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={isDisease ? "Disease name *" : "Symptom name *"} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {isDisease && <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />}
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button disabled={saving} type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
          {saving ? "Saving…" : isDisease ? "Add Disease" : "Add Symptom"}
        </button>
      </form>

      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${kind}…`} className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />

      {message && <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              {isDisease && <th className="px-4 py-3">Code</th>}
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">Loading…</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No entries yet.</td></tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                  {isDisease && <td className="px-4 py-3 text-slate-600">{item.code ?? "—"}</td>}
                  <td className="px-4 py-3">
                    <span className={item.isActive ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700" : "rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"}>
                      {item.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => void toggleActive(item)} className="text-xs font-medium text-teal-700 hover:underline">
                      {item.isActive ? "Deactivate" : "Activate"}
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
