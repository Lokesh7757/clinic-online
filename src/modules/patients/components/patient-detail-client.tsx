"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Archive, ArrowLeft, CalendarPlus, Clock, Edit3, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CLINIC_TIMEZONE, formatGenderLabel } from "@/modules/patients/schemas";
import type { PatientDetailResponse } from "@/modules/patients/types";
import { PatientFormDialog } from "./patient-form-dialog";

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function PatientDetailClient({ patientId }: { patientId: string }) {
  const [detail, setDetail] = useState<PatientDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitReason, setVisitReason] = useState("");
  const [creatingVisit, setCreatingVisit] = useState(false);
  const [acting, setActing] = useState(false);

  const loadPatient = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/patients/${patientId}`, { cache: "no-store" });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setError(json?.error?.message ?? "Could not load patient profile.");
        return;
      }
      setDetail(json as PatientDetailResponse);
    } catch {
      setError("Network error while loading patient profile.");
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    let active = true;

    fetch(`/api/patients/${patientId}`, { cache: "no-store" })
      .then(async (response) => {
        const json = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) {
          setError(json?.error?.message ?? "Could not load patient profile.");
          return;
        }
        setError(null);
        setDetail(json as PatientDetailResponse);
      })
      .catch(() => {
        if (active) setError("Network error while loading patient profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [patientId]);

  async function handleStatusToggle() {
    if (!detail) return;
    const action = detail.patient.archivedAt ? "restore" : "archive";
    setActing(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/patients/${detail.patient.id}/${action}`, {
        method: "POST",
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setError(json?.error?.message ?? `Could not ${action} patient.`);
        return;
      }
      setConfirmOpen(false);
      setNotice(action === "archive" ? "Patient record archived." : "Patient record restored.");
      await loadPatient();
    } catch {
      setError("Network error while updating patient status.");
    } finally {
      setActing(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
        <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-3xl">
        <Link
          href="/patients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline"
        >
          <ArrowLeft size={15} />
          Back to Patients
        </Link>
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error ?? "Patient was not found."}
        </div>
      </div>
    );
  }

  const { patient, visits, consultations, timeline, historyAvailability } = detail;
  const isArchived = Boolean(patient.archivedAt);

  return (
    <div className="mx-auto max-w-5xl print:max-w-none print:p-0">
      <div className="mb-4 hidden border-b border-slate-300 pb-3 print:block">
        <p className="text-xs font-semibold tracking-wider text-slate-600 uppercase">
          Clinic Management System · Patient Summary
        </p>
        <p className="mt-1 text-xs text-slate-500">Printed {formatDateTime(new Date().toISOString())}</p>
      </div>

      <Link
        href="/patients"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft size={15} />
        Back to Patients
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-teal-50 px-2.5 py-1 font-mono text-xs font-semibold text-teal-800">
              {patient.patientNumber}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                isArchived ? "bg-slate-200 text-slate-700" : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {isArchived ? "Archived" : "Active"}
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {patient.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Registered {formatDateTime(patient.createdAt)} · Last updated {formatDateTime(patient.updatedAt)}
            {isArchived && patient.archivedAt ? ` · Archived ${formatDateTime(patient.archivedAt)}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          {!isArchived && (
            <Button type="button" onClick={() => setVisitOpen(true)}>
              <CalendarPlus size={15} />
              New OPD Visit
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => window.print()}>
            <Printer size={15} />
            Print Summary
          </Button>
          <Button type="button" variant="secondary" onClick={() => setEditOpen(true)}>
            <Edit3 size={15} />
            Edit Patient
          </Button>
          <Button
            type="button"
            variant={isArchived ? "primary" : "secondary"}
            onClick={() => setConfirmOpen(true)}
          >
            {isArchived ? (
              <>
                <RotateCcw size={15} />
                Restore
              </>
            ) : (
              <>
                <Archive size={15} />
                Archive
              </>
            )}
          </Button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"
        >
          {notice}
        </div>
      )}

      {patient.allergies && (
        <section className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" />
          <div>
            <h2 className="text-sm font-semibold text-amber-950">Allergies</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm text-amber-900">{patient.allergies}</p>
          </div>
        </section>
      )}

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Demographics</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Gender</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{formatGenderLabel(patient.gender)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Date of Birth</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{formatDateOnly(patient.dateOfBirth)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Age</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {patient.ageYears !== null ? `${patient.ageYears} years` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Blood Group</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{patient.bloodGroup ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Contact Information</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Mobile Number</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{patient.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{patient.email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Emergency Contact</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{patient.emergencyContact ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Address</dt>
              <dd className="mt-0.5 whitespace-pre-wrap font-medium text-slate-900">
                {patient.address ?? "—"}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Relevant Medical History</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
          {patient.notes ?? "No medical history recorded."}
        </p>
        {!patient.allergies && (
          <p className="mt-3 text-xs text-slate-500">Allergies: None recorded.</p>
        )}
      </section>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">OPD Visits</h2>
          {visits.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No OPD visits recorded for this patient yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {visits.map((visit) => (
                <li key={visit.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-slate-900">
                      Token #{visit.tokenNumber} · {formatDateOnly(visit.visitDateKey)}
                    </p>
                    <p className="text-xs text-slate-500">{visit.reason ?? "No reason noted"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/consultation?visitId=${visit.id}`}
                      className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                    >
                      Consult
                    </Link>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {visit.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Consultation History</h2>
          {consultations.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No consultations recorded for this patient yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {consultations.map((c) => (
                <li key={c.id} className="py-2.5">
                  <p className="font-medium text-slate-900">{formatDateTime(c.createdAt)}</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {c.chiefComplaint ?? "No chief complaint recorded"}
                  </p>
                  {c.diagnosis && (
                    <p className="mt-0.5 text-xs text-teal-800">Diagnosis: {c.diagnosis}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Prescription History</h2>
          <p className="mt-2 text-sm text-slate-500">
            {historyAvailability.prescriptions
              ? "No prescriptions recorded for this patient yet."
              : "Prescription records will appear once the Prescriptions SQL table is enabled."}
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 print:hidden">
          <h2 className="text-base font-semibold text-slate-900">Billing History</h2>
          <p className="mt-2 text-sm text-slate-500">
            {historyAvailability.invoices
              ? "No invoices recorded for this patient yet."
              : "Billing records will appear once the Billing SQL table is enabled."}
          </p>
        </section>
      </div>

      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 print:hidden">
        <div className="flex items-center gap-2">
          <Clock size={16} className="text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">Patient Activity Timeline</h2>
        </div>
        {!timeline || timeline.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No timeline events recorded yet.
          </p>
        ) : (
          <ol className="mt-4 space-y-3 border-l-2 border-slate-100 pl-4 text-sm">
            {timeline.map((event) => (
              <li key={event.id} className="relative">
                <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full bg-teal-600" />
                <p className="font-medium text-slate-900">
                  {event.label}
                  {event.detail ? <span className="ml-2 font-normal text-xs text-slate-500">({event.detail})</span> : null}
                </p>
                <p className="text-xs text-slate-500">{formatDateTime(event.occurredAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <PatientFormDialog
        open={editOpen}
        mode="edit"
        initialPatient={patient}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          setNotice("Patient details updated.");
          void loadPatient();
        }}
      />

      {visitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-opd-visit-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 id="new-opd-visit-title" className="text-lg font-semibold text-slate-900">
              Start New OPD Visit
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Allocates today&apos;s next sequential token for {patient.fullName} ({patient.patientNumber}).
            </p>
            <div className="mt-4">
              <label htmlFor="visit-reason" className="block text-sm font-medium text-slate-700">
                Reason for visit (optional)
              </label>
              <textarea
                id="visit-reason"
                rows={3}
                maxLength={4000}
                value={visitReason}
                onChange={(e) => setVisitReason(e.target.value)}
                placeholder="e.g. Fever, follow-up, blood pressure check"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={creatingVisit}
                onClick={() => {
                  setVisitOpen(false);
                  setVisitReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={creatingVisit}
                onClick={async () => {
                  setCreatingVisit(true);
                  setError(null);
                  setNotice(null);
                  try {
                    const res = await fetch("/api/opd/visits", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        patientId: patient.id,
                        reason: visitReason.trim() || null,
                      }),
                    });
                    const json = await res.json().catch(() => null);
                    if (!res.ok) {
                      setError(json?.error?.message ?? "Could not create OPD visit.");
                      setVisitOpen(false);
                      return;
                    }
                    setVisitOpen(false);
                    setVisitReason("");
                    setNotice(
                      `Created OPD visit with Token #${json?.visit?.tokenNumber ?? ""}. View it in OPD & Tokens.`,
                    );
                    await loadPatient();
                  } catch {
                    setError("Network error while creating OPD visit.");
                    setVisitOpen(false);
                  } finally {
                    setCreatingVisit(false);
                  }
                }}
              >
                {creatingVisit ? "Allocating token…" : "Allocate Token"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-confirm-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 id="detail-confirm-title" className="text-lg font-semibold text-slate-900">
              {isArchived ? "Restore patient record?" : "Archive patient record?"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {isArchived
                ? `${patient.fullName} will be restored to the active patient list.`
                : `${patient.fullName} will be marked as archived. All historical visits and consultations remain preserved.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={acting} onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant={isArchived ? "primary" : "danger"}
                disabled={acting}
                onClick={() => void handleStatusToggle()}
              >
                {acting ? "Updating…" : isArchived ? "Confirm Restore" : "Confirm Archive"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
