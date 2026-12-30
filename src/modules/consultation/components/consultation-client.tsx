"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  History,
  Lock,
  ReceiptText,
  Save,
  Search,
  Stethoscope,
} from "lucide-react";
import { calculateBmi } from "@/modules/consultation/bmi";
import type { ConsultationQueueItem, ConsultationWorkspacePayload } from "@/modules/consultation/sql-service";
import { CLINIC_TIMEZONE, formatGenderLabel } from "@/modules/patients/schemas";

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  FINALIZED: "bg-emerald-100 text-emerald-800",
};

interface FormState {
  chiefComplaint: string;
  symptomDuration: string;
  historyOfPresentIllness: string;
  medicalHistory: string;
  examination: string;
  provisionalDiagnosis: string;
  diagnosis: string;
  treatmentAdvice: string;
  followUpDate: string;
  notes: string;
  systolicMmHg: string;
  diastolicMmHg: string;
  pulseBpm: string;
  temperatureC: string;
  oxygenSaturation: string;
  respiratoryRate: string;
  heightCm: string;
  weightKg: string;
}

function emptyForm(): FormState {
  return {
    chiefComplaint: "",
    symptomDuration: "",
    historyOfPresentIllness: "",
    medicalHistory: "",
    examination: "",
    provisionalDiagnosis: "",
    diagnosis: "",
    treatmentAdvice: "",
    followUpDate: "",
    notes: "",
    systolicMmHg: "",
    diastolicMmHg: "",
    pulseBpm: "",
    temperatureC: "",
    oxygenSaturation: "",
    respiratoryRate: "",
    heightCm: "",
    weightKg: "",
  };
}

function workspaceToForm(ws: ConsultationWorkspacePayload): FormState {
  const c = ws.consultation;
  const v = c?.vitals;
  return {
    chiefComplaint: c?.chiefComplaint ?? ws.visit.reason ?? "",
    symptomDuration: c?.symptomDuration ?? "",
    historyOfPresentIllness: c?.historyOfPresentIllness ?? "",
    medicalHistory: c?.medicalHistory ?? ws.patient.medicalNotes ?? "",
    examination: c?.examination ?? "",
    provisionalDiagnosis: c?.provisionalDiagnosis ?? "",
    diagnosis: c?.diagnosis ?? "",
    treatmentAdvice: c?.treatmentAdvice ?? "",
    followUpDate: c?.followUpDate ?? "",
    notes: c?.notes ?? "",
    systolicMmHg: v?.systolicMmHg != null ? String(v.systolicMmHg) : "",
    diastolicMmHg: v?.diastolicMmHg != null ? String(v.diastolicMmHg) : "",
    pulseBpm: v?.pulseBpm != null ? String(v.pulseBpm) : "",
    temperatureC: v?.temperatureC != null ? String(v.temperatureC) : "",
    oxygenSaturation: v?.oxygenSaturation != null ? String(v.oxygenSaturation) : "",
    respiratoryRate: v?.respiratoryRate != null ? String(v.respiratoryRate) : "",
    heightCm: v?.heightCm != null ? String(v.heightCm) : "",
    weightKg: v?.weightKg != null ? String(v.weightKg) : "",
  };
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function parseOptionalNum(val: string): number | null {
  if (!val.trim()) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function ConsultationClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedVisitId = searchParams.get("visitId") ?? "";

  const [queue, setQueue] = useState<ConsultationQueueItem[]>([]);
  const [queueSearch, setQueueSearch] = useState("");
  const [queueDate, setQueueDate] = useState("");
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueTick, setQueueTick] = useState(0);

  const [workspace, setWorkspace] = useState<ConsultationWorkspacePayload | null>(null);
  const [wsLoading, setWsLoading] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [activeTab, setActiveTab] = useState<"vitals" | "notes" | "history">("vitals");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Amendment form for finalized consultations
  const [amendOpen, setAmendOpen] = useState(false);
  const [amendReason, setAmendReason] = useState("");
  const [amendDiagnosis, setAmendDiagnosis] = useState("");
  const [amendAdvice, setAmendAdvice] = useState("");
  const [amendNotes, setAmendNotes] = useState("");

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (queueSearch.trim()) qs.set("search", queueSearch.trim());
    if (queueDate) qs.set("date", queueDate);

    fetch(`/api/consultations?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          items?: ConsultationQueueItem[];
          error?: { message?: string };
        } | null;
        if (!active) return;
        if (res.ok) {
          setQueue(json?.items ?? []);
        }
        setQueueLoading(false);
      })
      .catch(() => {
        if (active) setQueueLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queueSearch, queueDate, queueTick]);

  useEffect(() => {
    if (!selectedVisitId) return;
    let active = true;

    fetch(`/api/consultations/${selectedVisitId}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as
          | (ConsultationWorkspacePayload & { error?: { message?: string } })
          | null;
        if (!active) return;
        if (!res.ok || !json?.visit) {
          setError(json?.error?.message ?? "Could not load consultation workspace.");
          setWorkspace(null);
          setWsLoading(false);
          return;
        }
        setError(null);
        setNotice(null);
        setWorkspace(json);
        setForm(workspaceToForm(json));
        setAmendOpen(false);
        setAmendDiagnosis(json.consultation?.diagnosis ?? "");
        setAmendAdvice(json.consultation?.treatmentAdvice ?? "");
        setAmendNotes(json.consultation?.notes ?? "");
        setWsLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Could not reach the server.");
          setWsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedVisitId]);

  function selectVisit(visitId: string) {
    setError(null);
    setNotice(null);
    setWsLoading(true);
    router.push(`/consultation?visitId=${visitId}`);
  }

  function buildPayload(status: "DRAFT" | "IN_PROGRESS") {
    return {
      status,
      chiefComplaint: form.chiefComplaint || null,
      symptomDuration: form.symptomDuration || null,
      historyOfPresentIllness: form.historyOfPresentIllness || null,
      medicalHistory: form.medicalHistory || null,
      examination: form.examination || null,
      provisionalDiagnosis: form.provisionalDiagnosis || null,
      diagnosis: form.diagnosis || null,
      treatmentAdvice: form.treatmentAdvice || null,
      followUpDate: form.followUpDate || null,
      notes: form.notes || null,
      vitals: {
        systolicMmHg: form.systolicMmHg || null,
        diastolicMmHg: form.diastolicMmHg || null,
        pulseBpm: form.pulseBpm || null,
        temperatureC: form.temperatureC || null,
        oxygenSaturation: form.oxygenSaturation || null,
        respiratoryRate: form.respiratoryRate || null,
        heightCm: form.heightCm || null,
        weightKg: form.weightKg || null,
      },
    };
  }

  async function handleSave(status: "DRAFT" | "IN_PROGRESS") {
    if (!workspace) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/consultations/${workspace.visit.visitId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(status)),
      });
      const json = (await res.json().catch(() => null)) as
        | (ConsultationWorkspacePayload & { error?: { message?: string } })
        | null;
      if (!res.ok || !json?.visit) {
        setError(json?.error?.message ?? "Could not save consultation.");
        return;
      }
      setWorkspace(json);
      setForm(workspaceToForm(json));
      setNotice(status === "DRAFT" ? "Consultation draft saved." : "Marked as In Progress.");
      setQueueTick((t) => t + 1);
    } finally {
      setSaving(false);
    }
  }

  async function handleFinalize() {
    if (!workspace) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/consultations/${workspace.visit.visitId}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("IN_PROGRESS")),
      });
      const json = (await res.json().catch(() => null)) as
        | (ConsultationWorkspacePayload & { error?: { message?: string } })
        | null;
      if (!res.ok || !json?.visit) {
        setError(json?.error?.message ?? "Could not finalize consultation.");
        return;
      }
      setWorkspace(json);
      setForm(workspaceToForm(json));
      setAmendDiagnosis(json.consultation?.diagnosis ?? "");
      setAmendAdvice(json.consultation?.treatmentAdvice ?? "");
      setAmendNotes(json.consultation?.notes ?? "");
      setNotice("Consultation finalized and locked.");
      setQueueTick((t) => t + 1);
    } finally {
      setSaving(false);
    }
  }

  async function handleAmend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/consultations/${workspace.visit.visitId}/amend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: amendReason,
          diagnosis: amendDiagnosis || null,
          treatmentAdvice: amendAdvice || null,
          notes: amendNotes || null,
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | (ConsultationWorkspacePayload & { error?: { message?: string } })
        | null;
      if (!res.ok || !json?.visit) {
        setError(json?.error?.message ?? "Could not record amendment.");
        return;
      }
      setWorkspace(json);
      setForm(workspaceToForm(json));
      setAmendOpen(false);
      setAmendReason("");
      setNotice("Audited amendment recorded.");
    } finally {
      setSaving(false);
    }
  }

  const bmiPreview = calculateBmi(parseOptionalNum(form.heightCm), parseOptionalNum(form.weightKg));
  const isFinalized = workspace?.consultation?.status === "FINALIZED";

  function appendChip(field: "chiefComplaint" | "diagnosis", value: string) {
    if (isFinalized) return;
    setForm((prev) => {
      const cur = prev[field].trim();
      if (!cur) return { ...prev, [field]: value };
      if (cur.toLowerCase().includes(value.toLowerCase())) return prev;
      return { ...prev, [field]: `${cur}, ${value}` };
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            OPD Workspace
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">
            Consultation &amp; Vitals
          </h1>
          <p className="text-sm text-slate-500">
            Record vitals, clinical findings, diagnosis, and follow-up advice linked to OPD visits.
          </p>
        </div>
        <Link
          href="/opd"
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Back to OPD Queue
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left column: Visit queue selector */}
        <aside className="rounded-xl border border-slate-200 bg-white lg:col-span-4 xl:col-span-3">
          <div className="space-y-2 border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="Search patient or ID..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-teal-600"
              />
            </div>
            <input
              type="date"
              value={queueDate}
              onChange={(e) => setQueueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-teal-600"
            />
          </div>

          <div className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
            {queueLoading ? (
              <p className="p-4 text-xs text-slate-500">Loading visits...</p>
            ) : queue.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                No OPD visits found. Register a visit in OPD &amp; Tokens first.
              </p>
            ) : (
              queue.map((item) => {
                const selected = item.visitId === selectedVisitId;
                return (
                  <button
                    key={item.visitId}
                    type="button"
                    onClick={() => selectVisit(item.visitId)}
                    className={`flex w-full items-start justify-between gap-2 p-3 text-left transition ${
                      selected ? "bg-teal-50/80" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-teal-800">
                          #{item.tokenNumber}
                        </span>
                        <span className="truncate text-sm font-medium text-slate-900">
                          {item.patientName}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.patientNumber} • {item.visitDateKey}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.consultationStatus ? (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              STATUS_BADGE[item.consultationStatus] ?? "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {item.consultationStatus}
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            New
                          </span>
                        )}
                        {item.patientAllergies ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Allergy
                          </span>
                        ) : null}
                        {item.invoiceStatus ? (
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                            Bill: {item.invoiceStatus}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right column: Active workspace */}
        <section className="space-y-4 lg:col-span-8 xl:col-span-9">
          {!selectedVisitId ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <Stethoscope className="h-8 w-8 text-teal-700" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                Select an OPD Visit to Begin
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Pick a patient token from the queue on the left to record vitals, enter clinical
                notes, add a diagnosis, and finalize the consultation.
              </p>
            </div>
          ) : wsLoading && !workspace ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading consultation workspace...
            </div>
          ) : workspace ? (
            <>
              {!workspace.extendedSchemaAvailable ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  Core consultation &amp; vitals fields are active. Run{" "}
                  <code className="font-mono">database/migrations/005_consultation_lifecycle_and_vitals.sql</code>{" "}
                  on <code className="font-mono">ClinicManagement</code> to enable lifecycle locking,
                  follow-up dates, HPI, treatment advice, BMI storage, and audited amendments.
                </div>
              ) : null}

              {notice ? (
                <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                  {notice}
                </div>
              ) : null}
              {error ? (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                  {error}
                </div>
              ) : null}

              {/* Patient & Visit Header */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-xs font-bold text-teal-800">
                        Token #{workspace.visit.tokenNumber}
                      </span>
                      <Link
                        href={`/patients/${workspace.patient.patientId}`}
                        className="text-lg font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                      >
                        {workspace.patient.fullName}
                      </Link>
                      <span className="font-mono text-xs text-slate-500">
                        {workspace.patient.patientNumber}
                      </span>
                      {workspace.consultation ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            STATUS_BADGE[workspace.consultation.status]
                          }`}
                        >
                          {isFinalized ? <Lock className="h-3 w-3" /> : null}
                          {workspace.consultation.status}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {workspace.patient.ageYears !== null ? `${workspace.patient.ageYears} yrs` : "Age —"} ·{" "}
                      {formatGenderLabel(workspace.patient.gender)}
                      {workspace.patient.bloodGroup ? ` · ${workspace.patient.bloodGroup}` : ""}
                      {workspace.patient.phone ? ` · ${workspace.patient.phone}` : ""}
                      {` · Visit ${workspace.visit.visitDateKey}`}
                      {workspace.visit.reason ? ` · Reason: ${workspace.visit.reason}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/prescriptions?visitId=${workspace.visit.visitId}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                    >
                      Create Prescription
                    </Link>
                    {workspace.linkedInvoice ? (
                      <Link
                        href="/billing"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        {workspace.linkedInvoice.invoiceNumber} ({workspace.linkedInvoice.status})
                      </Link>
                    ) : (
                      <Link
                        href="/billing"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Billing
                      </Link>
                    )}
                  </div>
                </div>

                {workspace.patient.allergies ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span>
                      <strong>Allergies:</strong> {workspace.patient.allergies}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Section tabs */}
              <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
                {[
                  { id: "vitals", label: "Vitals", icon: Activity },
                  { id: "notes", label: "Clinical Notes & Diagnosis", icon: ClipboardList },
                  {
                    id: "history",
                    label: `History (${workspace.previousConsultations.length})`,
                    icon: History,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id as "vitals" | "notes" | "history")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-teal-700 text-white"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab: Vitals */}
              {activeTab === "vitals" ? (
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Systolic BP (mmHg)
                      </label>
                      <input
                        type="number"
                        disabled={isFinalized}
                        value={form.systolicMmHg}
                        onChange={(e) => setForm({ ...form, systolicMmHg: e.target.value })}
                        placeholder="120"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Diastolic BP (mmHg)
                      </label>
                      <input
                        type="number"
                        disabled={isFinalized}
                        value={form.diastolicMmHg}
                        onChange={(e) => setForm({ ...form, diastolicMmHg: e.target.value })}
                        placeholder="80"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Pulse (bpm)
                      </label>
                      <input
                        type="number"
                        disabled={isFinalized}
                        value={form.pulseBpm}
                        onChange={(e) => setForm({ ...form, pulseBpm: e.target.value })}
                        placeholder="72"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Temperature (°C)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        disabled={isFinalized}
                        value={form.temperatureC}
                        onChange={(e) => setForm({ ...form, temperatureC: e.target.value })}
                        placeholder="37.0"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        SpO2 (%)
                      </label>
                      <input
                        type="number"
                        disabled={isFinalized}
                        value={form.oxygenSaturation}
                        onChange={(e) => setForm({ ...form, oxygenSaturation: e.target.value })}
                        placeholder="98"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Resp. Rate (/min)
                      </label>
                      <input
                        type="number"
                        disabled={isFinalized}
                        value={form.respiratoryRate}
                        onChange={(e) => setForm({ ...form, respiratoryRate: e.target.value })}
                        placeholder="16"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Height (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        disabled={isFinalized}
                        value={form.heightCm}
                        onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                        placeholder="170"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        disabled={isFinalized}
                        value={form.weightKg}
                        onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                        placeholder="68"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm">
                    <span className="text-slate-600">Calculated BMI</span>
                    <span className="font-semibold text-slate-900">
                      {bmiPreview.bmi !== null
                        ? `${bmiPreview.bmi} kg/m² (${bmiPreview.category})`
                        : "Enter valid height & weight"}
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Tab: Clinical Notes & Diagnosis */}
              {activeTab === "notes" ? (
                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Chief Complaints
                      </label>
                      <textarea
                        rows={2}
                        disabled={isFinalized}
                        value={form.chiefComplaint}
                        onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                      {workspace.masters.symptoms.length > 0 && !isFinalized ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {workspace.masters.symptoms.slice(0, 8).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => appendChip("chiefComplaint", s.name)}
                              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                            >
                              + {s.name}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Symptom Duration
                      </label>
                      <input
                        disabled={isFinalized}
                        value={form.symptomDuration}
                        onChange={(e) => setForm({ ...form, symptomDuration: e.target.value })}
                        placeholder="e.g. 3 days"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        History of Present Illness
                      </label>
                      <textarea
                        rows={3}
                        disabled={isFinalized}
                        value={form.historyOfPresentIllness}
                        onChange={(e) => setForm({ ...form, historyOfPresentIllness: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Relevant Medical History
                      </label>
                      <textarea
                        rows={3}
                        disabled={isFinalized}
                        value={form.medicalHistory}
                        onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Clinical Examination
                    </label>
                    <textarea
                      rows={3}
                      disabled={isFinalized}
                      value={form.examination}
                      onChange={(e) => setForm({ ...form, examination: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Provisional Diagnosis
                      </label>
                      <input
                        disabled={isFinalized}
                        value={form.provisionalDiagnosis}
                        onChange={(e) => setForm({ ...form, provisionalDiagnosis: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Final Diagnosis
                      </label>
                      <input
                        disabled={isFinalized}
                        value={form.diagnosis}
                        onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                      {workspace.masters.diseases.length > 0 && !isFinalized ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {workspace.masters.diseases.slice(0, 8).map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => appendChip("diagnosis", d.name)}
                              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                            >
                              + {d.name}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Treatment Advice
                      </label>
                      <textarea
                        rows={3}
                        disabled={isFinalized}
                        value={form.treatmentAdvice}
                        onChange={(e) => setForm({ ...form, treatmentAdvice: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Follow-up Date
                      </label>
                      <input
                        type="date"
                        disabled={isFinalized}
                        value={form.followUpDate}
                        onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Additional Doctor Notes
                    </label>
                    <textarea
                      rows={2}
                      disabled={isFinalized}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                    />
                  </div>
                </div>
              ) : null}

              {/* Tab: History & Previous Vitals */}
              {activeTab === "history" ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="mb-3 text-sm font-semibold text-slate-900">
                      Previous Consultations &amp; Vitals
                    </h2>
                    {workspace.previousConsultations.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No prior consultations recorded for this patient.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-xs">
                          <thead className="border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="py-2 pr-3">Date</th>
                              <th className="py-2 pr-3">Complaint / Diagnosis</th>
                              <th className="py-2 pr-3">BP</th>
                              <th className="py-2 pr-3">Pulse</th>
                              <th className="py-2 pr-3">Temp</th>
                              <th className="py-2 pr-3">SpO2</th>
                              <th className="py-2">Weight / BMI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {workspace.previousConsultations.map((prev) => (
                              <tr key={prev.consultationId}>
                                <td className="py-2.5 pr-3 text-slate-700">
                                  <p className="font-medium">{prev.visitDateKey}</p>
                                  <p className="text-[11px] text-slate-400">#{prev.tokenNumber}</p>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <p className="font-medium text-slate-900">
                                    {prev.diagnosis || prev.chiefComplaint || "—"}
                                  </p>
                                  {prev.treatmentAdvice ? (
                                    <p className="text-[11px] text-slate-500">
                                      Advice: {prev.treatmentAdvice}
                                    </p>
                                  ) : null}
                                  {prev.followUpDate ? (
                                    <p className="text-[11px] text-teal-700">
                                      Follow-up: {prev.followUpDate}
                                    </p>
                                  ) : null}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-700">
                                  {prev.vitals?.systolicMmHg && prev.vitals?.diastolicMmHg
                                    ? `${prev.vitals.systolicMmHg}/${prev.vitals.diastolicMmHg}`
                                    : "—"}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-700">
                                  {prev.vitals?.pulseBpm ?? "—"}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-700">
                                  {prev.vitals?.temperatureC != null
                                    ? `${prev.vitals.temperatureC}°C`
                                    : "—"}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-700">
                                  {prev.vitals?.oxygenSaturation != null
                                    ? `${prev.vitals.oxygenSaturation}%`
                                    : "—"}
                                </td>
                                <td className="py-2.5 text-slate-700">
                                  {prev.vitals?.weightKg != null ? `${prev.vitals.weightKg} kg` : "—"}
                                  {prev.vitals?.bmi != null ? ` (${prev.vitals.bmi})` : ""}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {workspace.amendments.length > 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <h2 className="mb-3 text-sm font-semibold text-slate-900">
                        Audited Amendments
                      </h2>
                      <div className="divide-y divide-slate-100 text-xs">
                        {workspace.amendments.map((a) => (
                          <div key={a.amendmentId} className="py-2.5">
                            <p className="font-medium text-slate-900">{a.reason}</p>
                            <p className="text-slate-500">
                              {formatDateTime(a.amendedAt)}
                              {a.amendedByName ? ` • By ${a.amendedByName}` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Action Bar */}
              {activeTab !== "history" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                  {isFinalized ? (
                    <>
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                        <Lock className="h-3.5 w-3.5" />
                        Finalized on{" "}
                        {workspace.consultation?.finalizedAt
                          ? formatDateTime(workspace.consultation.finalizedAt)
                          : "record"}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAmendOpen((v) => !v)}
                        className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {amendOpen ? "Close Amendment" : "Record Audited Amendment"}
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-slate-500">
                        Saving keeps the OPD visit status unchanged so you control the queue.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSave("DRAFT")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save Draft
                        </button>
                        {workspace.extendedSchemaAvailable ? (
                          <>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSave("IN_PROGRESS")}
                              className="rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60"
                            >
                              Mark In Progress
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={handleFinalize}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Finalize Consultation
                            </button>
                          </>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ) : null}

              {/* Audited Amendment Form */}
              {isFinalized && amendOpen ? (
                <form
                  onSubmit={handleAmend}
                  className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4"
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                    Audited Correction (preserves original record in history)
                  </h3>
                  <input
                    required
                    minLength={5}
                    value={amendReason}
                    onChange={(e) => setAmendReason(e.target.value)}
                    placeholder="Reason for amendment *"
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    value={amendDiagnosis}
                    onChange={(e) => setAmendDiagnosis(e.target.value)}
                    placeholder="Updated diagnosis"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={amendAdvice}
                    onChange={(e) => setAmendAdvice(e.target.value)}
                    placeholder="Updated treatment advice"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={amendNotes}
                    onChange={(e) => setAmendNotes(e.target.value)}
                    placeholder="Updated doctor notes"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-amber-800 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-900 disabled:opacity-60"
                    >
                      Save Audited Amendment
                    </button>
                  </div>
                </form>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
