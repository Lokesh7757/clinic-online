"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  IpdAdmissionRecord,
  IpdChargeRecord,
  IpdDischargeSummaryRecord,
  IpdMedicineOrderRecord,
  IpdObservationRecord,
  IpdProgressNoteRecord,
  IpdTransferRecord,
} from "@/modules/ipd/types";

type TabId =
  | "overview"
  | "observations"
  | "notes"
  | "orders"
  | "mar"
  | "transfers"
  | "billing"
  | "discharge";

const TABS: Array<[TabId, string]> = [
  ["overview", "Overview"],
  ["observations", "Observations"],
  ["notes", "Progress Notes"],
  ["orders", "Medicine Orders"],
  ["mar", "MAR"],
  ["transfers", "Transfers"],
  ["billing", "Billing"],
  ["discharge", "Discharge"],
];

export function AdmissionWorkspaceClient({ admissionId }: { admissionId: string }) {
  const [tab, setTab] = useState<TabId>("overview");
  const [admission, setAdmission] = useState<IpdAdmissionRecord | null>(null);
  const [observations, setObservations] = useState<IpdObservationRecord[]>([]);
  const [notes, setNotes] = useState<IpdProgressNoteRecord[]>([]);
  const [orders, setOrders] = useState<IpdMedicineOrderRecord[]>([]);
  const [transfers, setTransfers] = useState<IpdTransferRecord[]>([]);
  const [charges, setCharges] = useState<IpdChargeRecord[]>([]);
  const [discharge, setDischarge] = useState<IpdDischargeSummaryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [noteText, setNoteText] = useState("");
  const [obsText, setObsText] = useState("");
  const [bpSys, setBpSys] = useState("");
  const [bpDia, setBpDia] = useState("");
  const [spo2, setSpo2] = useState("");

  const [chgDesc, setChgDesc] = useState("");
  const [chgQty, setChgQty] = useState("1");
  const [chgPrice, setChgPrice] = useState("");

  const [disDiag, setDisDiag] = useState("");
  const [disSummary, setDisSummary] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, oRes, nRes, mRes, tRes, cRes, dRes] = await Promise.all([
        fetch(`/api/ipd/admissions/${admissionId}`),
        fetch(`/api/ipd/admissions/${admissionId}/observations`),
        fetch(`/api/ipd/admissions/${admissionId}/notes`),
        fetch(`/api/ipd/admissions/${admissionId}/medicine-orders`),
        fetch(`/api/ipd/admissions/${admissionId}/transfers`),
        fetch(`/api/ipd/admissions/${admissionId}/charges`),
        fetch(`/api/ipd/admissions/${admissionId}/discharge`),
      ]);
      const aJson = (await aRes.json()) as { admission?: IpdAdmissionRecord; error?: { message?: string } };
      if (!aRes.ok || !aJson.admission) throw new Error(aJson.error?.message ?? "Failed to load admission.");
      setAdmission(aJson.admission);
      if (oRes.ok) setObservations(((await oRes.json()) as { observations?: IpdObservationRecord[] }).observations ?? []);
      if (nRes.ok) setNotes(((await nRes.json()) as { notes?: IpdProgressNoteRecord[] }).notes ?? []);
      if (mRes.ok) setOrders(((await mRes.json()) as { orders?: IpdMedicineOrderRecord[] }).orders ?? []);
      if (tRes.ok) setTransfers(((await tRes.json()) as { transfers?: IpdTransferRecord[] }).transfers ?? []);
      if (cRes.ok) setCharges(((await cRes.json()) as { charges?: IpdChargeRecord[] }).charges ?? []);
      if (dRes.ok) setDischarge(((await dRes.json()) as { summary?: IpdDischargeSummaryRecord | null }).summary ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admission workspace.");
    } finally {
      setLoading(false);
    }
  }, [admissionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function addObservation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/ipd/admissions/${admissionId}/observations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bpSystolic: bpSys ? Number(bpSys) : null,
        bpDiastolic: bpDia ? Number(bpDia) : null,
        spo2: spo2 ? Number(spo2) : null,
        observations: obsText.trim() || null,
      }),
    });
    if (!res.ok) {
      setError(((await res.json()) as { error?: { message?: string } }).error?.message ?? "Failed to record observation.");
      return;
    }
    setBpSys(""); setBpDia(""); setSpo2(""); setObsText("");
    setMessage("Observation recorded.");
    await load();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/ipd/admissions/${admissionId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noteType: "DOCTOR_PROGRESS", noteText, status: "COMPLETED" }),
    });
    if (!res.ok) {
      setError(((await res.json()) as { error?: { message?: string } }).error?.message ?? "Failed to save note.");
      return;
    }
    setNoteText("");
    setMessage("Progress note recorded.");
    await load();
  }

  async function addCharge(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const today = new Date().toISOString().slice(0, 10);
    const res = await fetch(`/api/ipd/admissions/${admissionId}/charges`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryCode: "OTHER",
        chargeDate: today,
        description: chgDesc,
        quantity: Number(chgQty || 1),
        unitPrice: Number(chgPrice || 0),
        discountAmount: 0,
      }),
    });
    if (!res.ok) {
      setError(((await res.json()) as { error?: { message?: string } }).error?.message ?? "Failed to add charge.");
      return;
    }
    setChgDesc(""); setChgPrice("");
    setMessage("IPD charge added.");
    await load();
  }

  async function handleDischarge(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm("Finalize discharge summary and release the bed?")) return;
    setError(null);
    const res = await fetch(`/api/ipd/admissions/${admissionId}/discharge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dischargeStatus: "RECOVERED",
        finalDiagnosis: disDiag,
        summaryText: disSummary,
        languageCode: "en",
      }),
    });
    if (!res.ok) {
      setError(((await res.json()) as { error?: { message?: string } }).error?.message ?? "Discharge failed.");
      return;
    }
    setMessage("Patient discharged and bed released.");
    await load();
  }

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading workspace…</div>;
  if (!admission) return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error ?? "Admission not found."}</div>;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-semibold text-teal-700">{admission.admissionNumber} · {admission.status}</p>
            <h2 className="text-xl font-bold text-slate-900">{admission.patientName ?? "Inpatient"}</h2>
            <p className="text-xs text-slate-500">
              {admission.wardName} / Bed {admission.bedNumber} · Admitted {new Date(admission.admittedAt).toLocaleString("en-IN")}
            </p>
          </div>
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
            {admission.admissionType}
          </span>
        </div>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</div>}
      {message && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{message}</div>}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === id ? "bg-teal-700 text-white" : "bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-2">
          <p><strong>Reason:</strong> {admission.admissionReason}</p>
          <p><strong>Provisional Diagnosis:</strong> {admission.provisionalDiagnosis ?? "-"}</p>
          <p><strong>Doctor:</strong> {admission.admittingDoctorName ?? admission.admittingDoctorId}</p>
          <p><strong>Initial Observations:</strong> {admission.initialObservations ?? "-"}</p>
        </div>
      )}

      {tab === "observations" && (
        <div className="space-y-4">
          <form onSubmit={addObservation} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
            <input type="number" placeholder="BP Sys" value={bpSys} onChange={(e) => setBpSys(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input type="number" placeholder="BP Dia" value={bpDia} onChange={(e) => setBpDia(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input type="number" placeholder="SpO2 %" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Notes" value={obsText} onChange={(e) => setObsText(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white sm:col-span-4 sm:justify-self-end">Record Observation</button>
          </form>
          <div className="space-y-2">
            {observations.map((o) => (
              <div key={o.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
                <strong>{new Date(o.observedAt).toLocaleString("en-IN")}</strong> · BP {o.bpSystolic ?? "-"}/{o.bpDiastolic ?? "-"} · SpO2 {o.spo2 ?? "-"}% · {o.observations ?? ""}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "notes" && (
        <div className="space-y-4">
          <form onSubmit={addNote} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
            <textarea required rows={3} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Daily doctor progress note…" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">Save Note</button>
          </form>
          <div className="space-y-2">
            {notes.map((n) => (
              <div key={n.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                <p className="text-xs text-slate-500">{n.noteType} · v{n.version} · {new Date(n.recordedAt).toLocaleString("en-IN")}</p>
                <p className="mt-1 whitespace-pre-wrap text-slate-800">{n.noteText}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "orders" && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-sm">
          {orders.length === 0 ? (
            <p className="text-slate-500">No medicine orders yet. Use POST /api/ipd/admissions/{admissionId}/medicine-orders to add scheduled orders.</p>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">{o.medicineNameSnapshot} {o.strengthSnapshot ?? ""}</p>
                <p className="text-xs text-slate-600">{o.dose} · {o.route} · {o.frequencyType} · Status: {o.status}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "mar" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Scheduled medication administration records are linked to each medicine order via{" "}
          <code>/api/ipd/medicine-orders/[orderId]/administrations</code>. Never auto-marks doses as administered; requires explicit reason for MISSED, HELD, or REFUSED doses.
        </div>
      )}

      {tab === "transfers" && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-sm">
          {transfers.length === 0 ? (
            <p className="text-slate-500">No ward/bed transfers recorded for this admission.</p>
          ) : (
            transfers.map((t) => (
              <div key={t.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                {new Date(t.transferredAt).toLocaleString("en-IN")} — {t.reason}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "billing" && (
        <div className="space-y-4">
          <form onSubmit={addCharge} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
            <input required placeholder="Charge description" value={chgDesc} onChange={(e) => setChgDesc(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
            <input type="number" min="1" value={chgQty} onChange={(e) => setChgQty(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="number" min="0" step="0.01" placeholder="Unit price (INR)" value={chgPrice} onChange={(e) => setChgPrice(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white sm:col-span-4 sm:justify-self-end">Add Charge</button>
          </form>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2 text-right">Qty</th>
                  <th className="px-4 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {charges.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2 text-xs text-slate-600">{c.chargeDate}</td>
                    <td className="px-4 py-2">{c.description}</td>
                    <td className="px-4 py-2 text-right">{c.quantity}</td>
                    <td className="px-4 py-2 text-right font-medium">₹{c.lineTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "discharge" && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {discharge ? (
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-emerald-700">Discharged — {discharge.dischargeStatus} (v{discharge.version})</p>
              <p><strong>Final Diagnosis:</strong> {discharge.finalDiagnosis}</p>
              <p className="whitespace-pre-wrap">{discharge.summaryText}</p>
              <p className="text-xs text-slate-500">Outstanding at discharge: ₹{discharge.outstandingBalance.toFixed(2)}</p>
              <button type="button" onClick={() => window.print()} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white print:hidden">
                Print A4 Discharge Summary
              </button>
            </div>
          ) : (
            <form onSubmit={handleDischarge} className="space-y-3">
              <input required placeholder="Final diagnosis" value={disDiag} onChange={(e) => setDisDiag(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <textarea required rows={4} placeholder="Discharge summary (minimum 10 characters)" value={disSummary} onChange={(e) => setDisSummary(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">
                Complete Discharge &amp; Release Bed
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
