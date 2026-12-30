"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LANGUAGE_CONFIG } from "@/modules/localization/config/languages";
import type { PrescriptionTemplateRecord } from "@/modules/localization/types";

export function TemplatesListClient() {
  const [templates, setTemplates] = useState<PrescriptionTemplateRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/prescription-templates");
      const json = (await res.json()) as {
        templates?: PrescriptionTemplateRecord[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load templates.");
      setTemplates(json.templates ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load templates.");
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

  async function handleDeactivate(id: string) {
    if (!window.confirm("Deactivate this prescription template?")) return;
    const res = await fetch(`/api/prescription-templates/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Failed to deactivate template.");
      return;
    }
    await load();
  }

  const filtered = templates.filter((t) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${t.templateName} ${t.category} ${t.description ?? ""}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search templates…"
          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <Link
          href="/prescription-templates/new"
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          New Template
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Loading templates…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          No prescription templates found. Create one to speed up repeatable prescription entry.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((t) => (
            <div key={t.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{t.templateName}</h2>
                  <p className="text-xs text-slate-500">
                    {t.category} · {LANGUAGE_CONFIG[t.languageCode]?.nativeName ?? t.languageCode} ·{" "}
                    {t.scope} · v{t.version}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    t.isActive
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              {t.description && <p className="text-sm text-slate-600">{t.description}</p>}
              <p className="text-xs text-slate-500">{t.items.length} medicine item(s)</p>
              <div className="flex items-center gap-3 pt-2 text-xs font-medium">
                <Link
                  href={`/prescription-templates/${t.id}`}
                  className="text-teal-700 hover:underline"
                >
                  Edit Template
                </Link>
                {t.isActive && (
                  <button
                    type="button"
                    onClick={() => void handleDeactivate(t.id)}
                    className="text-rose-700 hover:underline"
                  >
                    Deactivate
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
