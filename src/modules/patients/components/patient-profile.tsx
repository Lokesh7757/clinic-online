"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Download, Upload } from "lucide-react";

interface PatientDetail {
  id: string;
  patientNumber: string;
  fullName: string;
  gender: string;
  dateOfBirth: string | null;
  age: number | null;
  phone: string;
  alternatePhone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  bloodGroup: string | null;
  emergencyContact: string | null;
  generalMedicalHistory: string | null;
  additionalRemarks: string | null;
  ownerDoctorName?: string;
  isActive: boolean;
  createdAt: string;
}

interface NoteItem {
  id: string;
  note: string;
  doctorName?: string;
  createdAt: string;
  updatedAt: string;
}

interface AttachmentItem {
  id: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  attachmentType: string;
  createdAt: string;
}

export function PatientProfile({ patientId }: { patientId: string }) {
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [includeClinical, setIncludeClinical] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newNote, setNewNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/patients/${patientId}`);
      const json = (await res.json()) as {
        patient?: PatientDetail;
        notes?: NoteItem[];
        attachments?: AttachmentItem[];
        includeClinical?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.patient) {
        throw new Error(json.error?.message ?? "Could not load patient profile.");
      }
      setPatient(json.patient);
      setNotes(json.notes ?? []);
      setAttachments(json.attachments ?? []);
      setIncludeClinical(json.includeClinical ?? true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load patient.");
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!newNote.trim()) return;
    setSavingNote(true);
    setActionMessage(null);
    const res = await fetch(`/api/patients/${patientId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: newNote }),
    });
    if (res.ok) {
      setNewNote("");
      setActionMessage("Note saved.");
      await load();
    } else {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Failed to save note.");
    }
    setSavingNote(false);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setActionMessage(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("attachmentType", "PRESCRIPTION_IMAGE");

    const res = await fetch(`/api/patients/${patientId}/attachments`, {
      method: "POST",
      body: formData,
    });
    if (res.ok) {
      setActionMessage("Prescription attachment uploaded securely.");
      await load();
    } else {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Upload failed.");
    }
    setUploading(false);
    e.target.value = "";
  }

  async function handleToggleActive() {
    if (!patient) return;
    const res = await fetch(
      `/api/patients/${patientId}${patient.isActive ? "" : "?reactivate=true"}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      await load();
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-white p-6" />;
  }

  if (error && !patient) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!patient) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/patients" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-teal-700">
            <ArrowLeft size={14} /> Back to Patients
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">{patient.fullName}</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {patient.patientNumber} · {patient.gender}
            {patient.age !== null ? `, ${patient.age} yrs` : ""} · Assigned to{" "}
            {patient.ownerDoctorName ?? "Doctor"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={
              patient.isActive
                ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700"
                : "rounded-full bg-slate-200 px-3 py-1 text-xs font-medium text-slate-700"
            }
          >
            {patient.isActive ? "Active" : "Inactive"}
          </span>
          {includeClinical && (
            <button
              type="button"
              onClick={handleToggleActive}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {patient.isActive ? "Deactivate" : "Reactivate"}
            </button>
          )}
        </div>
      </div>

      {actionMessage && (
        <p className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-800">
          {actionMessage}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-slate-900">Personal details</h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div><dt className="text-slate-500">Phone</dt><dd className="font-medium text-slate-900">{patient.phone}</dd></div>
            {patient.alternatePhone && <div><dt className="text-slate-500">Alternate phone</dt><dd>{patient.alternatePhone}</dd></div>}
            <div><dt className="text-slate-500">Blood group</dt><dd>{patient.bloodGroup ?? "—"}</dd></div>
            <div><dt className="text-slate-500">Registered</dt><dd>{new Date(patient.createdAt).toLocaleDateString("en-IN")}</dd></div>
            <div><dt className="text-slate-500">Address</dt><dd>{[patient.address, patient.city, patient.state, patient.pincode].filter(Boolean).join(", ") || "—"}</dd></div>
            <div><dt className="text-slate-500">Emergency contact</dt><dd>{patient.emergencyContact ?? "—"}</dd></div>
          </dl>
        </section>

        <div className="space-y-6 lg:col-span-2">
          {includeClinical && (
            <>
              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">General medical history</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                  {patient.generalMedicalHistory || "No general medical history recorded yet."}
                </p>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">Patient notes &amp; remarks</h2>
                <form onSubmit={handleAddNote} className="mt-3 space-y-2">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    rows={3}
                    placeholder="Add a general note or remark (stored separately from future consultation notes)..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingNote || !newNote.trim()}
                    className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    {savingNote ? "Saving…" : "Add note"}
                  </button>
                </form>

                <div className="mt-4 space-y-3">
                  {notes.length === 0 ? (
                    <p className="text-sm text-slate-500">No notes added yet.</p>
                  ) : (
                    notes.map((n) => (
                      <article key={n.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                        <p className="whitespace-pre-wrap text-sm text-slate-800">{n.note}</p>
                        <p className="mt-1.5 text-xs text-slate-500">
                          {n.doctorName ?? "Doctor"} · {new Date(n.createdAt).toLocaleString("en-IN")}
                        </p>
                      </article>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Prescription images &amp; attachments</h2>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800">
                    <Upload size={14} />
                    {uploading ? "Uploading…" : "Upload JPG / PNG"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,application/pdf"
                      className="hidden"
                      onChange={handleUpload}
                      disabled={uploading}
                    />
                  </label>
                </div>

                <div className="mt-4 space-y-2">
                  {attachments.length === 0 ? (
                    <p className="text-sm text-slate-500">No prescription images uploaded yet.</p>
                  ) : (
                    attachments.map((att) => (
                      <div key={att.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm">
                        <div>
                          <p className="font-medium text-slate-800">{att.originalFileName}</p>
                          <p className="text-xs text-slate-500">
                            {att.mimeType} · {(att.fileSize / 1024).toFixed(1)} KB ·{" "}
                            {new Date(att.createdAt).toLocaleDateString("en-IN")}
                          </p>
                        </div>
                        <a
                          href={`/api/patients/${patientId}/attachments/${att.id}?download=true`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Download size={13} /> Download
                        </a>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}

          <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
            <h2 className="text-sm font-semibold text-slate-700">Future OPD &amp; Consultations (Planned — Phase 2)</h2>
            <p className="mt-1 text-xs text-slate-500">
              OPD visits, structured consultations, and generated prescriptions will appear here once Phase 2 is approved.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
