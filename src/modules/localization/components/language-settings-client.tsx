"use client";

import { useCallback, useEffect, useState } from "react";
import type { LanguageMetadata, SupportedLanguageCode } from "@/modules/localization/types";

interface LanguageApiItem extends LanguageMetadata {
  isEnabled: boolean;
}

export function LanguageSettingsClient() {
  const [languages, setLanguages] = useState<LanguageApiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/localization/languages");
      const json = (await res.json()) as {
        languages?: LanguageApiItem[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load languages.");
      setLanguages(json.languages ?? []);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load languages.");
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

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function toggleLanguage(code: SupportedLanguageCode) {
    if (code === "en") return;
    setLanguages((prev) =>
      prev.map((l) => (l.code === code ? { ...l, isEnabled: !l.isEnabled } : l)),
    );
    setDirty(true);
    setMessage(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/localization/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          languages: languages.map((l) => ({
            languageCode: l.code,
            isEnabled: l.isEnabled,
          })),
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to save language settings.");
      setDirty(false);
      setMessage("Language settings saved. Disabled languages remain readable on historical prescriptions.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save language settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading language settings…
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
      {dirty && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          You have unsaved changes.
        </div>
      )}

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {languages.map((lang) => (
          <div key={lang.code} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {lang.nativeName} <span className="text-sm font-normal text-slate-500">({lang.englishName})</span>
                </h2>
                {lang.isDefault && (
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                    Default Fallback
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Locale: <code>{lang.locale}</code> · Direction: {lang.displayDirection.toUpperCase()}
              </p>
              <p className="text-xs text-slate-500">{lang.offlineFontNote}</p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={lang.isEnabled}
                disabled={lang.isDefault}
                onChange={() => toggleLanguage(lang.code)}
                className="size-4 accent-teal-700 disabled:cursor-not-allowed"
              />
              {lang.isEnabled ? "Enabled" : "Disabled"}
            </label>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving || !dirty}
          onClick={() => void handleSave()}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Language Settings"}
        </button>
      </div>
    </div>
  );
}
