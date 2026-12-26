"use client";

import Link from "next/link";
import { useState } from "react";
import type { VisitRecord, VisitType } from "@/types/phase2";

interface PatientLite {
  id: string;
  patientNumber: string;
  fullName: string;
  phone: string;
}

export function OpdNewForm() {
  const [search, setSearch] = useState("");
  const [patients, setPatients] = useState<PatientLite[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [visitType, setVisitType] = useState<VisitType>("NEW_CONSULTATION");
  const [chiefComplaint, setChiefComplaint] = useState("");
  const [createdVisit, setCreatedVisit] = useState<VisitRecord | null>(null);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function findPatients() {
    setLoadingSearch(true);
    setError(null);
    const res = await fetch(`/api/patients?q=${encodeURIComponent(search.trim())}&status=active&pageSize=15`);
    const json = (await res.json()) as { items?: PatientLite[]; error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Failed to search patients.");
    else setPatients(json.items ?? []);
    setLoadingSearch(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPatientId) {
      setError("Select a patient first.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/opd/visits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: selectedPatientId,
        visitType,
        chiefComplaint: chiefComplaint || undefined,
      }),
    });
    const json = (await res.json()) as { visit?: VisitRecord; error?: { message?: string } };
    if (!res.ok || !json.visit) {
      setError(json.error?.message ?? "Could not create OPD visit.");
    } else {
      setCreatedVisit(json.visit);
    }
    setSaving(false);
  }

  if (createdVisit) {
    return (
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-6 text-teal-950">
        <p className="text-xs font-semibold uppercase text-teal-700">OPD Visit Registered</p>
        <p className="mt-2 text-4xl font-bold font-mono">Token #{createdVisit.tokenNumber}</p>
        <p className="mt-1 text-sm text-teal-800">
          Business date: {createdVisit.businessDate} · Status: {createdVisit.visitStatus}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`/consultations/${createdVisit.id}`} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
            Open Consultation
          </Link>
          <Link href="/opd/queue" className="rounded-lg border border-teal-300 bg-white px-4 py-2 text-sm font-medium text-teal-900">
            View Queue
          </Link>
          <button type="button" onClick={() => { setCreatedVisit(null); setChiefComplaint(""); setSelectedPatientId(""); }} className="rounded-lg border border-teal-300 px-4 py-2 text-sm">
            Register Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
      <div className="space-y-2">
        <label className="block text-sm font-medium text-slate-700">Search patient</label>
        <div className="flex gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, mobile, or patient number…" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="button" onClick={() => void findPatients()} disabled={loadingSearch} className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium hover:bg-slate-100">
            {loadingSearch ? "Searching…" : "Search"}
          </button>
        </div>
        {patients.length > 0 && (
          <select value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)} required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Select patient…</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.patientNumber}) — {p.phone}
              </option>
            ))}
          </select>
        )}
        <p className="text-xs text-slate-500">
          New patient? <Link href="/patients/new" className="text-teal-700 underline">Register patient first</Link>.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">Visit type</label>
          <select value={visitType} onChange={(e) => setVisitType(e.target.value as VisitType)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="NEW_CONSULTATION">New consultation</option>
            <option value="FOLLOW_UP">Follow-up</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Chief complaint (optional)</label>
          <input value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <button type="submit" disabled={saving || !selectedPatientId} className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60">
        {saving ? "Allocating token…" : "Generate Daily Token & Register"}
      </button>
    </form>
  );
}
