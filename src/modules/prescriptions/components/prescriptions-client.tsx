"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCircle2,
  Eye,
  FilePlus2,
  Lock,
  Printer,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { suggestPrescriptionQuantity } from "@/modules/prescriptions/quantity";
import type {
  PharmacyType,
  PrescriptionDetailRecord,
  PrescriptionStatus,
  PrescriptionSummaryRecord,
} from "@/modules/prescriptions/sql-service";
import { formatGenderLabel } from "@/modules/patients/schemas";

interface MasterOption {
  id: string;
  name: string;
  genericName?: string | null;
  strength?: string | null;
  form?: string | null;
  defaultRoute?: string | null;
}

interface BillableVisitOption {
  visitId: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  visitDateKey: string;
  tokenNumber: number;
}

interface DraftMedicineRow {
  medicineId: string | null;
  medicineNameSnapshot: string;
  genericNameSnapshot: string;
  strengthSnapshot: string;
  dosageFormSnapshot: string;
  dosage: string;
  frequencyId: string | null;
  frequencySnapshot: string;
  duration: string;
  routeId: string | null;
  routeSnapshot: string;
  foodInstructionId: string | null;
  foodInstructionSnapshot: string;
  quantity: string;
  additionalInstructions: string;
  pharmacyType: PharmacyType;
}

const STATUS_BADGE: Record<PrescriptionStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  FINALIZED: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-rose-100 text-rose-700 line-through",
};

export function PrescriptionsClient() {
  const searchParams = useSearchParams();
  const initialVisitId = searchParams.get("visitId") ?? "";

  const [items, setItems] = useState<PrescriptionSummaryRecord[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Masters options
  const [medicines, setMedicines] = useState<MasterOption[]>([]);
  const [dosages, setDosages] = useState<MasterOption[]>([]);
  const [frequencies, setFrequencies] = useState<MasterOption[]>([]);
  const [routes, setRoutes] = useState<MasterOption[]>([]);
  const [foodInstructions, setFoodInstructions] = useState<MasterOption[]>([]);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [visitSearch, setVisitSearch] = useState("");
  const [visitOptions, setVisitOptions] = useState<BillableVisitOption[]>([]);
  const [selectedVisitId, setSelectedVisitId] = useState("");
  const [selectedVisitLabel, setSelectedVisitLabel] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [generalAdvice, setGeneralAdvice] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [medSearch, setMedSearch] = useState("");
  const [rows, setRows] = useState<DraftMedicineRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Detail / A4 Print modal state
  const [activeRx, setActiveRx] = useState<PrescriptionDetailRecord | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [amendOpen, setAmendOpen] = useState(false);
  const [amendReason, setAmendReason] = useState("");
  const [amendDiagnosis, setAmendDiagnosis] = useState("");
  const [amendAdvice, setAmendAdvice] = useState("");
  const [amendNotes, setAmendNotes] = useState("");
  const [acting, setActing] = useState(false);

  // Fetch list
  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("search", search.trim());
    if (statusFilter) qs.set("status", statusFilter);
    if (dateFilter) qs.set("date", dateFilter);

    fetch(`/api/prescriptions?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          items?: PrescriptionSummaryRecord[];
          error?: { code?: string; message?: string };
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError({
            code: json?.error?.code,
            message: json?.error?.message ?? "Could not load prescriptions.",
          });
          setLoading(false);
          return;
        }
        setError(null);
        setItems(json?.items ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError({ message: "Could not reach the server." });
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [search, statusFilter, dateFilter, refreshTick]);

  // Fetch active master options when editor opens
  useEffect(() => {
    if (!editorOpen) return;
    let active = true;
    const loadCat = (cat: string) =>
      fetch(`/api/masters/${cat}?status=active&pageSize=100`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((j) => (Array.isArray(j?.items) ? (j.items as MasterOption[]) : []))
        .catch(() => []);

    Promise.all([
      loadCat("dosages"),
      loadCat("frequencies"),
      loadCat("routes"),
      loadCat("food-instructions"),
    ]).then(([d, f, r, fi]) => {
      if (!active) return;
      setDosages(d);
      setFrequencies(f);
      setRoutes(r);
      setFoodInstructions(fi);
    });
    return () => {
      active = false;
    };
  }, [editorOpen]);

  // Medicine master live search
  useEffect(() => {
    if (!editorOpen) return;
    let active = true;
    const qs = new URLSearchParams({ status: "active", pageSize: "15" });
    if (medSearch.trim()) qs.set("search", medSearch.trim());
    fetch(`/api/masters/medicines?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { items?: MasterOption[] } | null;
        if (active && res.ok) setMedicines(json?.items ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [editorOpen, medSearch]);

  // Visit search for linking a new prescription
  useEffect(() => {
    if (!editorOpen || editingId) return;
    let active = true;
    const qs = new URLSearchParams();
    if (visitSearch.trim()) qs.set("search", visitSearch.trim());
    fetch(`/api/billing/visits?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { visits?: BillableVisitOption[] } | null;
        if (active && res.ok) setVisitOptions(json?.visits ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [editorOpen, editingId, visitSearch]);

  // Auto-open editor when navigated from Consultation (?visitId=...)
  useEffect(() => {
    if (!initialVisitId) return;
    let active = true;
    fetch(`/api/prescriptions/visits/${initialVisitId}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          visit?: { visitId: string; visitDateKey: string; tokenNumber: number };
          patient?: { fullName: string; patientNumber: string };
          diagnosis?: string | null;
          existingPrescription?: { id: string } | null;
        } | null;
        if (!active || !res.ok || !json?.visit || !json?.patient) return;
        setEditingId(null);
        setSelectedVisitId(json.visit.visitId);
        setSelectedVisitLabel(
          `${json.patient.fullName} (${json.patient.patientNumber}) • Token #${json.visit.tokenNumber} • ${json.visit.visitDateKey}`,
        );
        setDiagnosis(json.diagnosis ?? "");
        setGeneralAdvice("");
        setFollowUpDate("");
        setAdditionalNotes("");
        setRows([]);
        setEditorError(null);
        setEditorOpen(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [initialVisitId]);

  function openNewPrescription() {
    setEditingId(null);
    setSelectedVisitId("");
    setSelectedVisitLabel("");
    setDiagnosis("");
    setGeneralAdvice("");
    setFollowUpDate("");
    setAdditionalNotes("");
    setRows([]);
    setEditorError(null);
    setEditorOpen(true);
  }

  async function openEditDraft(id: string) {
    const res = await fetch(`/api/prescriptions/${id}`, { cache: "no-store" });
    const json = (await res.json().catch(() => null)) as {
      prescription?: PrescriptionDetailRecord;
    } | null;
    const rx = json?.prescription;
    if (!res.ok || !rx) return;
    setEditingId(rx.id);
    setSelectedVisitId(rx.visitId ?? "");
    setSelectedVisitLabel(
      `${rx.patientName} (${rx.patientNumber})${rx.tokenNumber ? ` • Token #${rx.tokenNumber}` : ""}`,
    );
    setDiagnosis(rx.diagnosisSnapshot ?? "");
    setGeneralAdvice(rx.generalAdvice ?? "");
    setFollowUpDate(rx.followUpDate ?? "");
    setAdditionalNotes(rx.additionalInstructions ?? "");
    setRows(
      rx.items.map((it) => ({
        medicineId: it.medicineId,
        medicineNameSnapshot: it.medicineNameSnapshot,
        genericNameSnapshot: it.genericNameSnapshot ?? "",
        strengthSnapshot: it.strengthSnapshot ?? "",
        dosageFormSnapshot: it.dosageFormSnapshot ?? "",
        dosage: it.dosage ?? "",
        frequencyId: it.frequencyId,
        frequencySnapshot: it.frequencySnapshot ?? "",
        duration: it.duration ?? "",
        routeId: it.routeId,
        routeSnapshot: it.routeSnapshot ?? "",
        foodInstructionId: it.foodInstructionId,
        foodInstructionSnapshot: it.foodInstructionSnapshot ?? "",
        quantity: String(it.quantity),
        additionalInstructions: it.additionalInstructions ?? "",
        pharmacyType: it.pharmacyType,
      })),
    );
    setEditorError(null);
    setActiveRx(null);
    setEditorOpen(true);
  }

  async function openViewRx(id: string) {
    setDetailError(null);
    setCancelOpen(false);
    setAmendOpen(false);
    const res = await fetch(`/api/prescriptions/${id}`, { cache: "no-store" });
    const json = (await res.json().catch(() => null)) as {
      prescription?: PrescriptionDetailRecord;
      error?: { message?: string };
    } | null;
    if (!res.ok || !json?.prescription) {
      setError({ message: json?.error?.message ?? "Could not load prescription." });
      return;
    }
    setActiveRx(json.prescription);
    setAmendDiagnosis(json.prescription.diagnosisSnapshot ?? "");
    setAmendAdvice(json.prescription.generalAdvice ?? "");
    setAmendNotes(json.prescription.additionalInstructions ?? "");
  }

  function addMedicineRow(med: MasterOption) {
    setRows((prev) => [
      ...prev,
      {
        medicineId: med.id,
        medicineNameSnapshot: med.name,
        genericNameSnapshot: med.genericName ?? "",
        strengthSnapshot: med.strength ?? "",
        dosageFormSnapshot: med.form ?? "",
        dosage: dosages[0]?.name ?? "1 tablet",
        frequencyId: frequencies[0]?.id ?? null,
        frequencySnapshot: frequencies[0]?.name ?? "Twice daily",
        duration: "5 days",
        routeId: null,
        routeSnapshot: med.defaultRoute ?? routes[0]?.name ?? "Oral",
        foodInstructionId: null,
        foodInstructionSnapshot: foodInstructions[0]?.name ?? "After food",
        quantity: "10",
        additionalInstructions: "",
        pharmacyType: "IN_HOUSE",
      },
    ]);
  }

  function updateRow(idx: number, patch: Partial<DraftMedicineRow>) {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (
          patch.dosage !== undefined ||
          patch.frequencySnapshot !== undefined ||
          patch.duration !== undefined
        ) {
          const suggested = suggestPrescriptionQuantity(
            next.dosage,
            next.frequencySnapshot,
            next.duration,
          );
          if (suggested !== null) next.quantity = String(suggested);
        }
        return next;
      }),
    );
  }

  function moveRow(idx: number, dir: -1 | 1) {
    setRows((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx]!;
      copy[idx] = copy[target]!;
      copy[target] = temp;
      return copy;
    });
  }

  async function saveRx(finalizeAfter: boolean) {
    setEditorError(null);
    if (!selectedVisitId && !editingId) {
      setEditorError("Select an OPD visit first.");
      return;
    }
    if (finalizeAfter && rows.length === 0) {
      setEditorError("Add at least one medicine before finalizing.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        visitId: selectedVisitId || "1",
        diagnosisSnapshot: diagnosis || null,
        generalAdvice: generalAdvice || null,
        followUpDate: followUpDate || null,
        additionalInstructions: additionalNotes || null,
        items: rows.map((r, i) => ({
          medicineId: r.medicineId,
          medicineNameSnapshot: r.medicineNameSnapshot,
          genericNameSnapshot: r.genericNameSnapshot || null,
          strengthSnapshot: r.strengthSnapshot || null,
          dosageFormSnapshot: r.dosageFormSnapshot || null,
          dosage: r.dosage || null,
          frequencyId: r.frequencyId,
          frequencySnapshot: r.frequencySnapshot || null,
          duration: r.duration || null,
          routeId: r.routeId,
          routeSnapshot: r.routeSnapshot || null,
          foodInstructionId: r.foodInstructionId,
          foodInstructionSnapshot: r.foodInstructionSnapshot || null,
          quantity: Math.max(1, Math.floor(Number(r.quantity) || 1)),
          additionalInstructions: r.additionalInstructions || null,
          pharmacyType: r.pharmacyType,
          displayOrder: i,
        })),
      };

      const url = editingId ? `/api/prescriptions/${editingId}` : "/api/prescriptions";
      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        prescription?: PrescriptionDetailRecord;
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.prescription) {
        setEditorError(json?.error?.message ?? "Could not save prescription.");
        return;
      }

      let finalRx = json.prescription;
      if (finalizeAfter) {
        const finRes = await fetch(`/api/prescriptions/${finalRx.id}/finalize`, {
          method: "POST",
        });
        const finJson = (await finRes.json().catch(() => null)) as {
          prescription?: PrescriptionDetailRecord;
          error?: { message?: string };
        } | null;
        if (!finRes.ok || !finJson?.prescription) {
          setEditorError(finJson?.error?.message ?? "Saved as draft, but could not finalize.");
          setEditingId(finalRx.id);
          setRefreshTick((t) => t + 1);
          return;
        }
        finalRx = finJson.prescription;
      }

      setEditorOpen(false);
      setActiveRx(finalRx);
      setNotice(
        finalizeAfter
          ? `Prescription ${finalRx.prescriptionNumber ?? ""} finalized.`
          : `Prescription ${finalRx.prescriptionNumber ?? ""} saved as draft.`,
      );
      setRefreshTick((t) => t + 1);
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRx) return;
    setDetailError(null);
    setActing(true);
    try {
      const res = await fetch(`/api/prescriptions/${activeRx.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const json = (await res.json().catch(() => null)) as {
        prescription?: PrescriptionDetailRecord;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.prescription) {
        setDetailError(json?.error?.message ?? "Could not cancel prescription.");
        return;
      }
      setActiveRx(json.prescription);
      setCancelOpen(false);
      setCancelReason("");
      setRefreshTick((t) => t + 1);
    } finally {
      setActing(false);
    }
  }

  async function handleAmend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRx) return;
    setDetailError(null);
    setActing(true);
    try {
      const res = await fetch(`/api/prescriptions/${activeRx.id}/amend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: amendReason,
          diagnosisSnapshot: amendDiagnosis || null,
          generalAdvice: amendAdvice || null,
          additionalInstructions: amendNotes || null,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        prescription?: PrescriptionDetailRecord;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.prescription) {
        setDetailError(json?.error?.message ?? "Could not save amendment.");
        return;
      }
      setActiveRx(json.prescription);
      setAmendOpen(false);
      setAmendReason("");
      setRefreshTick((t) => t + 1);
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            OPD Workspace
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">
            Prescriptions
          </h1>
          <p className="text-sm text-slate-500">
            Create, manage, and print A4 prescriptions linked to OPD visits.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewPrescription}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          <FilePlus2 className="h-4 w-4" />
          New Prescription
        </button>
      </div>

      {notice ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 print:hidden">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
          <p className="font-semibold">
            {error.code === "PRESCRIPTION_SCHEMA_MISSING"
              ? "Prescription database migration required"
              : "Unable to load prescriptions"}
          </p>
          <p className="mt-0.5 text-xs">{error.message}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2.5 print:hidden">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search RX #, patient name, ID, or phone..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="FINALIZED">Finalized</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white print:hidden">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">RX Number</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">OPD Visit</th>
              <th className="px-4 py-3">Diagnosis</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Loading prescriptions...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No prescriptions recorded yet. Click <strong>New Prescription</strong> to create one.
                </td>
              </tr>
            ) : (
              items.map((rx) => (
                <tr key={rx.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-800">
                    {rx.prescriptionNumber ?? "DRAFT"}
                    <p className="font-sans font-normal text-slate-500">{rx.prescriptionDate}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/patients/${rx.patientId}`}
                      className="font-medium text-slate-900 hover:text-teal-700 hover:underline"
                    >
                      {rx.patientName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {rx.patientNumber}
                      {rx.patientPhone ? ` · ${rx.patientPhone}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {rx.tokenNumber ? `Token #${rx.tokenNumber}` : "—"}
                    <p className="text-slate-400">{rx.visitDateKey ?? "—"}</p>
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-700">
                    {rx.diagnosisSnapshot ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{rx.itemCount}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[rx.status]}`}
                    >
                      {rx.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void openViewRx(rx.id)}
                        className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-teal-700"
                        title="View / Print"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      {rx.status === "DRAFT" ? (
                        <button
                          type="button"
                          onClick={() => void openEditDraft(rx.id)}
                          className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Editor Modal */}
      {editorOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 print:hidden">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId ? "Edit Draft Prescription" : "New Prescription"}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editorError ? (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {editorError}
              </div>
            ) : null}

            <div className="space-y-4">
              {/* Visit selector */}
              {editingId || selectedVisitId ? (
                <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm">
                  <span className="font-medium text-teal-900">{selectedVisitLabel}</span>
                  {!editingId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVisitId("");
                        setSelectedVisitLabel("");
                      }}
                      className="text-xs font-medium text-teal-800 hover:underline"
                    >
                      Change
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase text-slate-500">
                    1. Select OPD Visit *
                  </label>
                  <input
                    value={visitSearch}
                    onChange={(e) => setVisitSearch(e.target.value)}
                    placeholder="Search patient name or ID..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="max-h-36 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                    {visitOptions.map((v) => (
                      <button
                        key={v.visitId}
                        type="button"
                        onClick={() => {
                          setSelectedVisitId(v.visitId);
                          setSelectedVisitLabel(
                            `${v.patientName} (${v.patientNumber}) • Token #${v.tokenNumber} • ${v.visitDateKey}`,
                          );
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50"
                      >
                        <span className="font-medium text-slate-900">
                          {v.patientName} ({v.patientNumber})
                        </span>
                        <span className="text-slate-500">
                          Token #{v.tokenNumber} • {v.visitDateKey}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Diagnosis & Advice */}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Diagnosis</label>
                  <input
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Follow-up Date
                  </label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Add medicine from active Medicine Master */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-xs font-semibold uppercase text-slate-500">
                  2. Add Medicine from Master
                </label>
                <input
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  placeholder="Search active medicines by name, generic, brand, or strength..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                {medicines.length > 0 ? (
                  <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                    {medicines.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => addMedicineRow(m)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 hover:border-teal-400 hover:bg-teal-50"
                      >
                        + {m.name}
                        {m.strength ? ` (${m.strength})` : ""}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No active medicines found. Add medicines in Masters Management first.
                  </p>
                )}
              </div>

              {/* Medicine rows */}
              <div className="space-y-2.5">
                {rows.map((row, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {row.medicineNameSnapshot}
                        {row.strengthSnapshot ? ` — ${row.strengthSnapshot}` : ""}
                      </p>
                      <div className="flex items-center gap-1">
                        <select
                          value={row.pharmacyType}
                          onChange={(e) =>
                            updateRow(idx, { pharmacyType: e.target.value as PharmacyType })
                          }
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="IN_HOUSE">In-house</option>
                          <option value="EXTERNAL">External</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => moveRow(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveRow(idx, 1)}
                          disabled={idx === rows.length - 1}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRows((p) => p.filter((_, i) => i !== idx))}
                          className="rounded p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                      <input
                        list={`dosage-opts-${idx}`}
                        value={row.dosage}
                        onChange={(e) => updateRow(idx, { dosage: e.target.value })}
                        placeholder="Dosage"
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                      <datalist id={`dosage-opts-${idx}`}>
                        {dosages.map((d) => (
                          <option key={d.id} value={d.name} />
                        ))}
                      </datalist>

                      <input
                        list={`freq-opts-${idx}`}
                        value={row.frequencySnapshot}
                        onChange={(e) => updateRow(idx, { frequencySnapshot: e.target.value })}
                        placeholder="Frequency"
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                      <datalist id={`freq-opts-${idx}`}>
                        {frequencies.map((f) => (
                          <option key={f.id} value={f.name} />
                        ))}
                      </datalist>

                      <input
                        value={row.duration}
                        onChange={(e) => updateRow(idx, { duration: e.target.value })}
                        placeholder="Duration (e.g. 5 days)"
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />

                      <input
                        list={`route-opts-${idx}`}
                        value={row.routeSnapshot}
                        onChange={(e) => updateRow(idx, { routeSnapshot: e.target.value })}
                        placeholder="Route"
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                      <datalist id={`route-opts-${idx}`}>
                        {routes.map((r) => (
                          <option key={r.id} value={r.name} />
                        ))}
                      </datalist>

                      <input
                        list={`food-opts-${idx}`}
                        value={row.foodInstructionSnapshot}
                        onChange={(e) =>
                          updateRow(idx, { foodInstructionSnapshot: e.target.value })
                        }
                        placeholder="Food timing"
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                      <datalist id={`food-opts-${idx}`}>
                        {foodInstructions.map((fi) => (
                          <option key={fi.id} value={fi.name} />
                        ))}
                      </datalist>

                      <input
                        type="number"
                        min={1}
                        value={row.quantity}
                        onChange={(e) => updateRow(idx, { quantity: e.target.value })}
                        placeholder="Qty"
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    General Advice
                  </label>
                  <textarea
                    rows={2}
                    value={generalAdvice}
                    onChange={(e) => setGeneralAdvice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Additional Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={additionalNotes}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveRx(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveRx(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finalize Prescription
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* View & Dedicated A4 Print Modal */}
      {activeRx ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 print:static print:bg-white print:p-0">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl print:max-h-none print:rounded-none print:p-0 print:shadow-none">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {activeRx.prescriptionNumber ?? "DRAFT"}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_BADGE[activeRx.status]}`}
                >
                  {activeRx.status}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {activeRx.status === "FINALIZED" ? "Print / Reprint A4" : "Print Preview"}
                </button>
                {activeRx.status === "DRAFT" ? (
                  <button
                    type="button"
                    onClick={() => void openEditDraft(activeRx.id)}
                    className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    Edit Draft
                  </button>
                ) : null}
                {activeRx.status === "FINALIZED" ? (
                  <button
                    type="button"
                    onClick={() => setAmendOpen((v) => !v)}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900"
                  >
                    Amend
                  </button>
                ) : null}
                {activeRx.status !== "CANCELLED" ? (
                  <button
                    type="button"
                    onClick={() => setCancelOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveRx(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {detailError ? (
              <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 print:hidden">
                {detailError}
              </div>
            ) : null}

            {/* Dedicated Black-and-White Friendly A4 Print Document */}
            <article className="border border-slate-200 p-6 text-slate-900 print:border-0 print:p-4">
              <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
                <div>
                  <h2 className="text-xl font-bold">{activeRx.clinic.clinicName}</h2>
                  {activeRx.clinic.address ? (
                    <p className="text-xs text-slate-700">{activeRx.clinic.address}</p>
                  ) : null}
                  {activeRx.clinic.phone ? (
                    <p className="text-xs text-slate-700">Phone: {activeRx.clinic.phone}</p>
                  ) : null}
                </div>
                <div className="text-right text-xs">
                  {activeRx.clinic.doctorName ? (
                    <p className="text-sm font-bold">{activeRx.clinic.doctorName}</p>
                  ) : null}
                  {activeRx.clinic.registrationNo ? (
                    <p>Reg. No: {activeRx.clinic.registrationNo}</p>
                  ) : null}
                  <p className="mt-1 font-mono font-semibold">
                    {activeRx.prescriptionNumber ?? "DRAFT"}
                  </p>
                </div>
              </header>

              <section className="mt-3 grid grid-cols-2 gap-2 border-b border-slate-300 pb-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">Patient:</span>{" "}
                  <strong>{activeRx.patientName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">ID:</span> {activeRx.patientNumber}
                </div>
                <div>
                  <span className="text-slate-500">Age / Gender:</span>{" "}
                  {activeRx.patientAgeYears ?? "—"}y / {formatGenderLabel(activeRx.patientGender)}
                </div>
                <div>
                  <span className="text-slate-500">Date:</span> {activeRx.prescriptionDate}
                </div>
                {activeRx.patientPhone ? (
                  <div>
                    <span className="text-slate-500">Mobile:</span> {activeRx.patientPhone}
                  </div>
                ) : null}
                {activeRx.tokenNumber ? (
                  <div>
                    <span className="text-slate-500">Token:</span> #{activeRx.tokenNumber}
                  </div>
                ) : null}
              </section>

              {activeRx.diagnosisSnapshot ? (
                <p className="mt-3 text-xs">
                  <strong>Diagnosis:</strong> {activeRx.diagnosisSnapshot}
                </p>
              ) : null}

              <table className="mt-4 w-full border-collapse text-left text-xs">
                <thead className="border-y border-slate-900 bg-slate-50 print:bg-transparent">
                  <tr>
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-2">Medicine</th>
                    <th className="py-2 pr-2">Dosage</th>
                    <th className="py-2 pr-2">Frequency</th>
                    <th className="py-2 pr-2">Duration</th>
                    <th className="py-2 pr-2">Route / Food</th>
                    <th className="py-2 text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeRx.items.map((item, idx) => (
                    <tr key={item.id} className="break-inside-avoid">
                      <td className="py-2 pr-2 align-top">{idx + 1}</td>
                      <td className="py-2 pr-2 align-top">
                        <p className="font-semibold">
                          {item.medicineNameSnapshot}
                          {item.strengthSnapshot ? ` ${item.strengthSnapshot}` : ""}
                        </p>
                        {item.pharmacyType === "EXTERNAL" ? (
                          <span className="text-[10px] font-medium uppercase">
                            [External Pharmacy]
                          </span>
                        ) : null}
                        {item.additionalInstructions ? (
                          <p className="text-[11px] text-slate-600">{item.additionalInstructions}</p>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2 align-top">{item.dosage ?? "—"}</td>
                      <td className="py-2 pr-2 align-top">{item.frequencySnapshot ?? "—"}</td>
                      <td className="py-2 pr-2 align-top">{item.duration ?? "—"}</td>
                      <td className="py-2 pr-2 align-top">
                        {[item.routeSnapshot, item.foodInstructionSnapshot]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </td>
                      <td className="py-2 text-right align-top font-semibold">{item.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <footer className="mt-6 space-y-2 border-t border-slate-300 pt-3 text-xs">
                {activeRx.generalAdvice ? (
                  <p>
                    <strong>General Advice:</strong> {activeRx.generalAdvice}
                  </p>
                ) : null}
                {activeRx.additionalInstructions ? (
                  <p>
                    <strong>Instructions:</strong> {activeRx.additionalInstructions}
                  </p>
                ) : null}
                {activeRx.followUpDate ? (
                  <p>
                    <strong>Follow-up Date:</strong> {activeRx.followUpDate}
                  </p>
                ) : null}
                <div className="mt-10 flex justify-end">
                  <div className="border-t border-slate-900 px-8 pt-1 text-center">
                    <p className="font-semibold">{activeRx.clinic.doctorName || "Doctor Signature"}</p>
                  </div>
                </div>
              </footer>
            </article>

            {cancelOpen ? (
              <form onSubmit={handleCancel} className="mt-4 space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-4 print:hidden">
                <p className="text-xs font-semibold text-rose-900">
                  Cancel Prescription (record is preserved for audit)
                </p>
                <input
                  required
                  minLength={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for cancellation *"
                  className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button type="submit" disabled={acting} className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white">
                    Confirm Cancel
                  </button>
                </div>
              </form>
            ) : null}

            {amendOpen ? (
              <form onSubmit={handleAmend} className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 print:hidden">
                <p className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900">
                  <Lock className="h-3.5 w-3.5" />
                  Audited Amendment
                </p>
                <input
                  required
                  minLength={5}
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  placeholder="Reason for correction *"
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
                  placeholder="Updated general advice"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <div className="flex justify-end">
                  <button type="submit" disabled={acting} className="rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white">
                    Save Amendment
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
