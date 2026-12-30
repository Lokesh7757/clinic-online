"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { VitalsForm } from "@/modules/consultations/components/vitals-form";
import { PrescriptionLanguageSelector } from "@/modules/localization/components/language-selector";
import { SUPPORTED_LANGUAGE_CODES } from "@/modules/localization/config/languages";
import type {
  PrescriptionTemplateRecord,
  SupportedLanguageCode,
} from "@/modules/localization/types";
import { MedicineSelect, type MedicineOption } from "@/modules/medicines/components/medicine-select";
import type {
  ConsultationRecord,
  DiseaseRecord,
  DosageForm,
  MealTiming,
  PrescriptionRecord,
  SymptomRecord,
  VisitRecord,
  VitalsRecord,
} from "@/types/phase2";

interface DraftRxItem {
  medicineId?: string;
  medicineNameSnapshot: string;
  strengthSnapshot?: string;
  dosageFormSnapshot: DosageForm;
  dose: string;
  frequency: string;
  duration: string;
  quantity: number;
  mealTiming: MealTiming;
  specialInstructions?: string;
}

export function ConsultationWorkspace({ visitId }: { visitId: string }) {
  const [visit, setVisit] = useState<VisitRecord | null>(null);
  const [consultation, setConsultation] = useState<ConsultationRecord | null>(null);
  const [vitals, setVitals] = useState<VitalsRecord[]>([]);
  const [history, setHistory] = useState<ConsultationRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [diseases, setDiseases] = useState<DiseaseRecord[]>([]);
  const [symptoms, setSymptoms] = useState<SymptomRecord[]>([]);

  const [chiefComplaints, setChiefComplaints] = useState("");
  const [examinationFindings, setExaminationFindings] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [treatmentPlan, setTreatmentPlan] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [amendmentReason, setAmendmentReason] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [selectedDiseases, setSelectedDiseases] = useState<string[]>([]);

  const [rxItems, setRxItems] = useState<DraftRxItem[]>([]);
  const [pickedMed, setPickedMed] = useState<MedicineOption | null>(null);
  const [rxDose, setRxDose] = useState("1 tab");
  const [rxFreq, setRxFreq] = useState("Twice daily");
  const [rxDuration, setRxDuration] = useState("5 days");
  const [rxQty, setRxQty] = useState("10");
  const [rxMeal, setRxMeal] = useState<MealTiming>("AFTER_FOOD");
  const [rxInstructions, setRxInstructions] = useState("");
  const [rxFulfillment, setRxFulfillment] = useState<"IN_CLINIC" | "EXTERNAL" | "MIXED">("EXTERNAL");
  const [rxLanguage, setRxLanguage] = useState<SupportedLanguageCode>("en");
  const [enabledLanguages, setEnabledLanguages] = useState<readonly SupportedLanguageCode[]>(
    SUPPORTED_LANGUAGE_CODES,
  );
  const [templates, setTemplates] = useState<PrescriptionTemplateRecord[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, dRes, sRes, langRes, tplRes] = await Promise.all([
        fetch(`/api/consultations/${visitId}`),
        fetch("/api/diseases?activeOnly=true"),
        fetch("/api/symptoms?activeOnly=true"),
        fetch("/api/localization/languages"),
        fetch("/api/prescription-templates?activeOnly=true"),
      ]);
      const cJson = (await cRes.json()) as {
        visit?: VisitRecord;
        consultation?: ConsultationRecord | null;
        vitals?: VitalsRecord[];
        history?: ConsultationRecord[];
        prescriptions?: PrescriptionRecord[];
        error?: { message?: string };
      };
      if (!cRes.ok || !cJson.visit) throw new Error(cJson.error?.message ?? "Failed to load consultation.");
      setVisit(cJson.visit);
      setConsultation(cJson.consultation ?? null);
      setVitals(cJson.vitals ?? []);
      setHistory(cJson.history ?? []);
      setPrescriptions(cJson.prescriptions ?? []);
      if (cJson.consultation) {
        setChiefComplaints(cJson.consultation.chiefComplaints ?? "");
        setExaminationFindings(cJson.consultation.examinationFindings ?? "");
        setDiagnosis(cJson.consultation.diagnosis ?? "");
        setTreatmentPlan(cJson.consultation.treatmentPlan ?? "");
        setFollowUpDate(cJson.consultation.followUpDate ?? "");
      }
      if (dRes.ok) {
        const dj = (await dRes.json()) as { diseases?: DiseaseRecord[] };
        setDiseases(dj.diseases ?? []);
      }
      if (sRes.ok) {
        const sj = (await sRes.json()) as { symptoms?: SymptomRecord[] };
        setSymptoms(sj.symptoms ?? []);
      }
      if (langRes.ok) {
        const lj = (await langRes.json()) as {
          languages?: Array<{ code: SupportedLanguageCode; isEnabled: boolean }>;
        };
        const active = (lj.languages ?? []).filter((l) => l.isEnabled).map((l) => l.code);
        if (active.length > 0) setEnabledLanguages(active);
      }
      if (tplRes.ok) {
        const tj = (await tplRes.json()) as { templates?: PrescriptionTemplateRecord[] };
        setTemplates(tj.templates ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load consultation.");
    } finally {
      setLoading(false);
    }
  }, [visitId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveConsultation(complete: boolean) {
    setSaving(true);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/consultations/${visitId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chiefComplaints,
        examinationFindings,
        diagnosis,
        treatmentPlan,
        followUpDate: followUpDate || undefined,
        symptomIds: selectedSymptoms,
        diseaseIds: selectedDiseases,
        complete,
        amendmentReason: consultation?.status === "COMPLETED" ? amendmentReason : undefined,
      }),
    });
    const json = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Save failed.");
    else {
      setMessage(complete ? "Consultation completed." : "Consultation draft saved.");
      setAmendmentReason("");
      await load();
    }
    setSaving(false);
  }

  function addRxItem() {
    if (!pickedMed) return;
    setRxItems((prev) => [
      ...prev,
      {
        medicineId: pickedMed.id,
        medicineNameSnapshot: pickedMed.medicineName,
        strengthSnapshot: pickedMed.strength ?? undefined,
        dosageFormSnapshot: pickedMed.dosageForm,
        dose: rxDose,
        frequency: rxFreq,
        duration: rxDuration,
        quantity: Number(rxQty || 1),
        mealTiming: rxMeal,
        specialInstructions: rxInstructions || undefined,
      },
    ]);
    setPickedMed(null);
    setRxInstructions("");
  }

  function applySelectedTemplate() {
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (!tpl) return;
    if (
      rxItems.length > 0 &&
      !window.confirm("Add template items to the current draft prescription?")
    ) {
      return;
    }
    setRxItems((prev) => [
      ...prev,
      ...tpl.items.map((it) => ({
        medicineId: it.medicineId ?? undefined,
        medicineNameSnapshot: it.medicineNameSnapshot,
        strengthSnapshot: it.strengthSnapshot ?? undefined,
        dosageFormSnapshot: it.dosageFormSnapshot as DosageForm,
        dose: it.dose,
        frequency: it.frequency,
        duration: it.duration,
        quantity: it.quantity,
        mealTiming: it.mealTiming as MealTiming,
        specialInstructions: it.specialInstructions ?? undefined,
      })),
    ]);
    if (enabledLanguages.includes(tpl.languageCode)) {
      setRxLanguage(tpl.languageCode);
    }
    setSelectedTemplateId("");
    setMessage(`Applied template "${tpl.templateName}" to draft. Review before finalizing.`);
  }

  async function createPrescription(finalize: boolean) {
    if (!consultation) {
      setError("Save the consultation draft before creating a prescription.");
      return;
    }
    if (rxItems.length === 0) {
      setError("Add at least one medicine to the prescription.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/prescriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        consultationId: consultation.id,
        diagnosisReference: diagnosis || undefined,
        followUpDate: followUpDate || undefined,
        fulfillmentType: rxFulfillment,
        languageCode: rxLanguage,
        finalize,
        items: rxItems,
      }),
    });
    const json = (await res.json()) as { prescription?: PrescriptionRecord; error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Failed to save prescription.");
    else {
      setRxItems([]);
      setMessage(`Prescription ${finalize ? "finalized" : "saved as draft"}.`);
      await load();
    }
    setSaving(false);
  }

  if (loading) return <div className="h-48 animate-pulse rounded-xl bg-white p-6" />;
  if (!visit) return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error ?? "Visit not found."}</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase text-teal-700">Token #{visit.tokenNumber} · {visit.visitStatus}</p>
          <h1 className="text-2xl font-semibold text-slate-900">{visit.patientName ?? "Patient Consultation"}</h1>
        </div>
        <Link href="/opd/queue" className="text-sm text-teal-700 hover:underline">Back to Queue</Link>
      </div>

      {message && <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <VitalsForm visitId={visitId} onSaved={() => void load()} />

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Consultation Notes ({consultation?.status ?? "NEW"})</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <textarea value={chiefComplaints} onChange={(e) => setChiefComplaints(e.target.value)} rows={2} placeholder="Chief complaints" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <textarea value={examinationFindings} onChange={(e) => setExaminationFindings(e.target.value)} rows={2} placeholder="Examination findings" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Diagnosis summary" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <textarea value={treatmentPlan} onChange={(e) => setTreatmentPlan(e.target.value)} rows={2} placeholder="Treatment plan" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
        </div>

        {(symptoms.length > 0 || diseases.length > 0) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <select multiple value={selectedSymptoms} onChange={(e) => setSelectedSymptoms(Array.from(e.target.selectedOptions, (o) => o.value))} className="h-24 rounded-lg border border-slate-300 p-2 text-xs">
              {symptoms.map((s) => <option key={s.id} value={s.id}>{s.symptomName}</option>)}
            </select>
            <select multiple value={selectedDiseases} onChange={(e) => setSelectedDiseases(Array.from(e.target.selectedOptions, (o) => o.value))} className="h-24 rounded-lg border border-slate-300 p-2 text-xs">
              {diseases.map((d) => <option key={d.id} value={d.id}>{d.diseaseName}</option>)}
            </select>
          </div>
        )}

        {consultation?.status === "COMPLETED" && (
          <input value={amendmentReason} onChange={(e) => setAmendmentReason(e.target.value)} placeholder="Required: reason for amending completed consultation" className="w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm" />
        )}

        <div className="flex gap-2">
          <button type="button" disabled={saving} onClick={() => void saveConsultation(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
            Save Draft
          </button>
          <button type="button" disabled={saving} onClick={() => void saveConsultation(true)} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
            Complete Consultation
          </button>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Prescription Builder</h2>
          <div className="flex flex-wrap items-center gap-2">
            <PrescriptionLanguageSelector
              value={rxLanguage}
              onChange={setRxLanguage}
              enabledCodes={enabledLanguages}
            />
            {templates.length > 0 && (
              <div className="flex items-center gap-1">
                <select
                  aria-label="Prescription Template"
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="">Apply template…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.templateName} ({t.languageCode.toUpperCase()})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedTemplateId}
                  onClick={applySelectedTemplate}
                  className="rounded-lg border border-teal-700 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                >
                  Apply
                </button>
              </div>
            )}
            <select value={rxFulfillment} onChange={(e) => setRxFulfillment(e.target.value as "IN_CLINIC" | "EXTERNAL" | "MIXED")} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs">
              <option value="EXTERNAL">External Pharmacy</option>
              <option value="IN_CLINIC">In-Clinic Dispensing</option>
              <option value="MIXED">Mixed</option>
            </select>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-6">
          <div className="sm:col-span-2">
            <MedicineSelect value={pickedMed?.id ?? ""} onSelect={setPickedMed} />
          </div>
          <input value={rxDose} onChange={(e) => setRxDose(e.target.value)} placeholder="Dose" className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm" />
          <input value={rxFreq} onChange={(e) => setRxFreq(e.target.value)} placeholder="Frequency" className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm" />
          <input value={rxDuration} onChange={(e) => setRxDuration(e.target.value)} placeholder="Duration" className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm" />
          <input type="number" min={1} value={rxQty} onChange={(e) => setRxQty(e.target.value)} placeholder="Qty" className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm" />
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={rxMeal} onChange={(e) => setRxMeal(e.target.value as MealTiming)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm">
            <option value="AFTER_FOOD">After food</option>
            <option value="BEFORE_FOOD">Before food</option>
            <option value="WITH_FOOD">With food</option>
            <option value="EMPTY_STOMACH">Empty stomach</option>
            <option value="NOT_SPECIFIED">Not specified</option>
          </select>
          <input value={rxInstructions} onChange={(e) => setRxInstructions(e.target.value)} placeholder="Special instructions" className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
          <button type="button" onClick={addRxItem} disabled={!pickedMed} className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
            + Add Item
          </button>
        </div>

        {rxItems.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
            {rxItems.map((it, idx) => (
              <li key={idx} className="flex items-center justify-between px-3 py-2">
                <span>
                  <strong>{it.medicineNameSnapshot}</strong> {it.strengthSnapshot ?? ""} · {it.dose} · {it.frequency} · {it.duration} (Qty {it.quantity})
                </span>
                <button type="button" onClick={() => setRxItems((prev) => prev.filter((_, i) => i !== idx))} className="text-xs text-red-700 hover:underline">Remove</button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex gap-2">
          <button type="button" disabled={saving || rxItems.length === 0} onClick={() => void createPrescription(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm disabled:opacity-50">Save Rx Draft</button>
          <button type="button" disabled={saving || rxItems.length === 0} onClick={() => void createPrescription(true)} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Finalize Prescription</button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <h3 className="font-semibold text-slate-900">Previous Vitals ({vitals.length})</h3>
          {vitals.slice(0, 3).map((vt) => (
            <p key={vt.id} className="mt-1 text-xs text-slate-600">
              {new Date(vt.measuredAt).toLocaleDateString("en-IN")} · BP {vt.bpSystolic ?? "—"}/{vt.bpDiastolic ?? "—"} · Pulse {vt.pulseRate ?? "—"} · SpO2 {vt.spo2 ?? "—"}%
            </p>
          ))}
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <h3 className="font-semibold text-slate-900">Prescriptions ({prescriptions.length}) &amp; Visits ({history.length})</h3>
          <ul className="mt-1 space-y-1 text-xs">
            {prescriptions.map((rx) => (
              <li key={rx.id}>
                <Link href={`/prescriptions/${rx.id}`} className="text-teal-700 hover:underline">
                  {new Date(rx.prescriptionDate).toLocaleDateString("en-IN")} — {rx.items.length} item(s) ({rx.status}) · {rx.languageCode.toUpperCase()}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
