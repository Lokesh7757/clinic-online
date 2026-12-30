"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MedicineSelect, type MedicineOption } from "@/modules/medicines/components/medicine-select";
import {
  LANGUAGE_CONFIG,
  SUPPORTED_LANGUAGE_CODES,
} from "@/modules/localization/config/languages";
import type {
  PrescriptionTemplateItem,
  PrescriptionTemplateRecord,
  SupportedLanguageCode,
  TemplateCategory,
  TemplateScope,
} from "@/modules/localization/types";

export function TemplateEditorClient({ templateId }: { templateId?: string }) {
  const router = useRouter();
  const isEdit = Boolean(templateId);

  const [templateName, setTemplateName] = useState("");
  const [category, setCategory] = useState<TemplateCategory>("GENERAL");
  const [description, setDescription] = useState("");
  const [languageCode, setLanguageCode] = useState<SupportedLanguageCode>("en");
  const [scope, setScope] = useState<TemplateScope>("DOCTOR");
  const [defaultClinicalInstructions, setDefaultClinicalInstructions] = useState("");
  const [defaultFollowUpInstructions, setDefaultFollowUpInstructions] = useState("");
  const [items, setItems] = useState<PrescriptionTemplateItem[]>([]);

  const [pickedMed, setPickedMed] = useState<MedicineOption | null>(null);
  const [dose, setDose] = useState("1 tab");
  const [frequency, setFrequency] = useState("Twice daily");
  const [duration, setDuration] = useState("5 days");
  const [quantity, setQuantity] = useState("10");
  const [mealTiming, setMealTiming] = useState("AFTER_FOOD");
  const [specialInstructions, setSpecialInstructions] = useState("");

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!templateId) return;
    let active = true;
    fetch(`/api/prescription-templates/${encodeURIComponent(templateId)}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          template?: PrescriptionTemplateRecord;
          error?: { message?: string };
        };
        if (!res.ok || !json.template) {
          throw new Error(json.error?.message ?? "Failed to load template.");
        }
        if (!active) return;
        const t = json.template;
        setTemplateName(t.templateName);
        setCategory(t.category);
        setDescription(t.description ?? "");
        setLanguageCode(t.languageCode);
        setScope(t.scope);
        setDefaultClinicalInstructions(t.defaultClinicalInstructions ?? "");
        setDefaultFollowUpInstructions(t.defaultFollowUpInstructions ?? "");
        setItems(t.items ?? []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load template.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [templateId]);

  function addMedicineItem() {
    if (!pickedMed) return;
    setItems((prev) => [
      ...prev,
      {
        medicineId: pickedMed.id,
        medicineNameSnapshot: pickedMed.medicineName,
        strengthSnapshot: pickedMed.strength ?? null,
        dosageFormSnapshot: pickedMed.dosageForm,
        dose,
        frequency,
        duration,
        quantity: Number(quantity || 1),
        mealTiming,
        specialInstructions: specialInstructions.trim() || null,
        sortOrder: prev.length,
      },
    ]);
    setPickedMed(null);
    setSpecialInstructions("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const url = isEdit
        ? `/api/prescription-templates/${encodeURIComponent(templateId as string)}`
        : "/api/prescription-templates";
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateName,
          category,
          description: description.trim() || null,
          languageCode,
          scope,
          defaultClinicalInstructions: defaultClinicalInstructions.trim() || null,
          defaultFollowUpInstructions: defaultFollowUpInstructions.trim() || null,
          items,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Failed to save template.");
      setMessage(isEdit ? "Template updated." : "Template created.");
      if (!isEdit) router.push("/prescription-templates");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save template.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading template…
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 sm:col-span-2">
          Template Name *
          <input
            type="text"
            required
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="e.g. Standard Adult Fever Follow-up"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as TemplateCategory)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="GENERAL">General Consultation</option>
            <option value="FEVER">Fever</option>
            <option value="COLD_COUGH">Cold &amp; Cough</option>
            <option value="GASTRIC">Gastric Complaints</option>
            <option value="FOLLOW_UP">Follow-up</option>
            <option value="CUSTOM">Custom</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Default Language
          <select
            value={languageCode}
            onChange={(e) => setLanguageCode(e.target.value as SupportedLanguageCode)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {SUPPORTED_LANGUAGE_CODES.map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_CONFIG[code].nativeName} ({LANGUAGE_CONFIG[code].englishName})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Scope
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as TemplateScope)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="DOCTOR">Doctor-only</option>
            <option value="CLINIC">Clinic-wide (Admin only)</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Description
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 sm:col-span-2">
          Default Clinical Instructions
          <textarea
            rows={2}
            value={defaultClinicalInstructions}
            onChange={(e) => setDefaultClinicalInstructions(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 sm:col-span-2">
          Default Follow-up Instructions
          <input
            type="text"
            value={defaultFollowUpInstructions}
            onChange={(e) => setDefaultFollowUpInstructions(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
      </div>

      <section className="space-y-3 border-t border-slate-200 pt-4">
        <h2 className="text-sm font-semibold text-slate-900">Template Medicine Suggestions</h2>
        <p className="text-xs text-slate-500">
          Applying a template only populates editable draft prescription fields and never auto-finalizes.
        </p>
        <div className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <MedicineSelect value={pickedMed?.id ?? ""} onSelect={(m) => setPickedMed(m)} />
          </div>
          <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Dose" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <input value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder="Frequency" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Duration" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Qty" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <select value={mealTiming} onChange={(e) => setMealTiming(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
            <option value="AFTER_FOOD">After Food</option>
            <option value="BEFORE_FOOD">Before Food</option>
            <option value="WITH_FOOD">With Food</option>
            <option value="EMPTY_STOMACH">Empty Stomach</option>
            <option value="AT_BEDTIME">At Bedtime</option>
          </select>
          <input value={specialInstructions} onChange={(e) => setSpecialInstructions(e.target.value)} placeholder="Notes (optional)" className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
          <button
            type="button"
            disabled={!pickedMed}
            onClick={addMedicineItem}
            className="rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-50"
          >
            Add Medicine to Template
          </button>
        </div>

        {items.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {items.map((item, idx) => (
              <li key={`${item.medicineNameSnapshot}-${idx}`} className="flex items-center justify-between px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">
                    {item.medicineNameSnapshot} {item.strengthSnapshot ?? ""}
                  </span>{" "}
                  — {item.dose}, {item.frequency}, {item.duration} (Qty: {item.quantity})
                </div>
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-rose-700 hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => router.push("/prescription-templates")}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {saving ? "Saving…" : isEdit ? "Update Template" : "Create Template"}
        </button>
      </div>
    </form>
  );
}
