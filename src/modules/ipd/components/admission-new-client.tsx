"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdmissionType, IpdBedRecord, IpdWardRecord } from "@/modules/ipd/types";

interface PatientOption {
  id: string;
  fullName: string;
  phone: string;
}

export function AdmissionNewClient() {
  const router = useRouter();
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [wards, setWards] = useState<IpdWardRecord[]>([]);
  const [beds, setBeds] = useState<IpdBedRecord[]>([]);

  const [patientId, setPatientId] = useState("");
  const [wardId, setWardId] = useState("");
  const [bedId, setBedId] = useState("");
  const [admissionType, setAdmissionType] = useState<AdmissionType>("PLANNED");
  const [admissionReason, setAdmissionReason] = useState("");
  const [provisionalDiagnosis, setProvisionalDiagnosis] = useState("");
  const [initialObservations, setInitialObservations] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/patients?limit=50"),
      fetch("/api/ipd/wards"),
      fetch("/api/ipd/beds"),
    ])
      .then(async ([pRes, wRes, bRes]) => {
        const pj = (await pRes.json()) as { patients?: PatientOption[] };
        const wj = (await wRes.json()) as { wards?: IpdWardRecord[] };
        const bj = (await bRes.json()) as { beds?: IpdBedRecord[] };
        if (!active) return;
        setPatients(pj.patients ?? []);
        setWards(wj.wards ?? []);
        setBeds(bj.beds ?? []);
      })
      .catch(() => {
        if (active) setError("Failed to load patients, wards, or beds.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableBeds = beds.filter(
    (b) => b.status === "AVAILABLE" && (!wardId || b.wardId === wardId),
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/ipd/admissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          wardId,
          bedId,
          admissionType,
          admissionReason,
          provisionalDiagnosis: provisionalDiagnosis.trim() || null,
          initialObservations: initialObservations.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        admission?: { id: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.admission) {
        throw new Error(json.error?.message ?? "Failed to create admission.");
      }
      router.push(`/ipd/admissions/${json.admission.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create admission.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading patients and available beds…
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 sm:col-span-2">
          Patient *
          <select
            required
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select registered patient…</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.phone})
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600">
          Ward *
          <select
            required
            value={wardId}
            onChange={(e) => {
              setWardId(e.target.value);
              setBedId("");
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select ward…</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.wardName} ({w.wardType})
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600">
          Available Bed *
          <select
            required
            value={bedId}
            onChange={(e) => setBedId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select available bed…</option>
            {availableBeds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.bedNumber} — {b.wardName ?? ""}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600">
          Admission Type
          <select
            value={admissionType}
            onChange={(e) => setAdmissionType(e.target.value as AdmissionType)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="PLANNED">Planned</option>
            <option value="EMERGENCY">Emergency</option>
          </select>
        </label>

        <label className="text-xs font-medium text-slate-600">
          Provisional Diagnosis
          <input
            type="text"
            value={provisionalDiagnosis}
            onChange={(e) => setProvisionalDiagnosis(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="text-xs font-medium text-slate-600 sm:col-span-2">
          Admission Reason *
          <input
            type="text"
            required
            value={admissionReason}
            onChange={(e) => setAdmissionReason(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="text-xs font-medium text-slate-600 sm:col-span-2">
          Initial Clinical Observations
          <textarea
            rows={3}
            value={initialObservations}
            onChange={(e) => setInitialObservations(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => router.push("/ipd/admissions")}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {saving ? "Admitting…" : "Confirm Admission"}
        </button>
      </div>
    </form>
  );
}
