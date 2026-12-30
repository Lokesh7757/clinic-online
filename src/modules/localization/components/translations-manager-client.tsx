"use client";

import { useCallback, useEffect, useState } from "react";
import { SUPPORTED_LANGUAGE_CODES, LANGUAGE_CONFIG } from "@/modules/localization/config/languages";
import type {
  SupportedLanguageCode,
  TranslationCategory,
  TranslationEntryRecord,
  TranslationKeyDefinition,
  TranslationRevisionRecord,
} from "@/modules/localization/types";

export function TranslationsManagerClient() {
  const [selectedLang, setSelectedLang] = useState<SupportedLanguageCode>("hi");
  const [entries, setEntries] = useState<TranslationEntryRecord[]>([]);
  const [defaults, setDefaults] = useState<TranslationKeyDefinition[]>([]);
  const [revisions, setRevisions] = useState<TranslationRevisionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editNeedsReview, setEditNeedsReview] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/localization/translations?language=${selectedLang}`);
      const json = (await res.json()) as {
        translations?: TranslationEntryRecord[];
        defaults?: TranslationKeyDefinition[];
        revisions?: TranslationRevisionRecord[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to load translations.");
      setEntries(json.translations ?? []);
      setDefaults(json.defaults ?? []);
      setRevisions(json.revisions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load translations.");
    } finally {
      setLoading(false);
    }
  }, [selectedLang]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function startEdit(def: TranslationKeyDefinition, existing?: TranslationEntryRecord) {
    setEditingKey(def.keyName);
    setEditText(existing?.translatedText ?? def.defaults[selectedLang] ?? "");
    setEditNeedsReview(
      existing ? existing.needsMedicalReview : Boolean(def.needsMedicalReview[selectedLang]),
    );
    setEditReason("");
    setMessage(null);
    setError(null);
  }

  async function handleSave(def: TranslationKeyDefinition, existing?: TranslationEntryRecord) {
    if (!editText.trim()) {
      setError("Translation text cannot be empty.");
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = existing
        ? await fetch(`/api/localization/translations/${encodeURIComponent(existing.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              translatedText: editText.trim(),
              needsMedicalReview: editNeedsReview,
              changeReason: editReason.trim() || "Updated by administrator",
            }),
          })
        : await fetch("/api/localization/translations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              keyName: def.keyName,
              category: def.category as TranslationCategory,
              description: def.description,
              isClinicalTerm: def.isClinicalTerm,
              isRequired: def.isRequired,
              languageCode: selectedLang,
              translatedText: editText.trim(),
              needsMedicalReview: editNeedsReview,
              changeReason: editReason.trim() || "Clinic override added",
            }),
          });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to save translation.");
      setEditingKey(null);
      setMessage(`Saved translation for ${def.keyName} (${selectedLang}).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save translation.");
    } finally {
      setSaving(false);
    }
  }

  const byKey = new Map(entries.map((e) => [e.keyName, e]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          {SUPPORTED_LANGUAGE_CODES.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setSelectedLang(code);
                setEditingKey(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                selectedLang === code
                  ? "bg-teal-700 text-white"
                  : "border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {LANGUAGE_CONFIG[code].nativeName} ({LANGUAGE_CONFIG[code].englishName})
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          English values serve as fallback for missing entries.
        </span>
      </div>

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

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Key / Category</th>
              <th className="px-4 py-3">English Baseline</th>
              <th className="px-4 py-3">
                {LANGUAGE_CONFIG[selectedLang].englishName} Value
              </th>
              <th className="px-4 py-3">Review Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading translations…
                </td>
              </tr>
            ) : (
              defaults.map((def) => {
                const existing = byKey.get(def.keyName);
                const needsReview = existing
                  ? existing.needsMedicalReview
                  : def.needsMedicalReview[selectedLang];
                const isEditing = editingKey === def.keyName;

                return (
                  <tr key={def.keyName} className="align-top">
                    <td className="px-4 py-3">
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
                        {def.keyName}
                      </code>
                      <p className="mt-1 text-xs text-slate-500">
                        {def.category}
                        {def.isClinicalTerm ? " · clinical" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{def.defaults.en}</td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                          <input
                            type="text"
                            value={editReason}
                            onChange={(e) => setEditReason(e.target.value)}
                            placeholder="Reason for change (audit log)"
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                          />
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                            <input
                              type="checkbox"
                              checked={editNeedsReview}
                              onChange={(e) => setEditNeedsReview(e.target.checked)}
                            />
                            Requires native-language medical review
                          </label>
                        </div>
                      ) : (
                        <span
                          style={{ fontFamily: LANGUAGE_CONFIG[selectedLang].fontFamily }}
                          className="text-slate-900"
                        >
                          {existing?.translatedText ?? def.defaults[selectedLang]}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {needsReview ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Review Required
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                          Verified
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isEditing ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingKey(null)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSave(def, existing)}
                            className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-medium text-white"
                          >
                            {saving ? "Saving…" : "Save"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(def, existing)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {revisions.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Recent Revision History</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-3">When</th>
                  <th className="py-1.5 pr-3">Key</th>
                  <th className="py-1.5 pr-3">Lang</th>
                  <th className="py-1.5 pr-3">Version</th>
                  <th className="py-1.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {revisions.slice(0, 10).map((rev) => (
                  <tr key={rev.id}>
                    <td className="py-1.5 pr-3 text-slate-600">
                      {new Date(rev.changedAt).toLocaleString("en-IN")}
                    </td>
                    <td className="py-1.5 pr-3 font-mono">{rev.keyName}</td>
                    <td className="py-1.5 pr-3">{rev.languageCode}</td>
                    <td className="py-1.5 pr-3">
                      v{rev.previousVersion} → v{rev.newVersion}
                    </td>
                    <td className="py-1.5 text-slate-600">{rev.changeReason ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
