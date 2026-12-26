"use client";

import { useState } from "react";

export function VitalsForm({
  visitId,
  onSaved,
}: {
  visitId: string;
  onSaved: () => void;
}) {
  const [bpSystolic, setBpSystolic] = useState("");
  const [bpDiastolic, setBpDiastolic] = useState("");
  const [pulseRate, setPulseRate] = useState("");
  const [temperatureC, setTemperatureC] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [spo2, setSpo2] = useState("");
  const [respiratoryRate, setRespiratoryRate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      bpSystolic: bpSystolic || undefined,
      bpDiastolic: bpDiastolic || undefined,
      pulseRate: pulseRate || undefined,
      temperatureC: temperatureC || undefined,
      weightKg: weightKg || undefined,
      heightCm: heightCm || undefined,
      spo2: spo2 || undefined,
      respiratoryRate: respiratoryRate || undefined,
      notes: notes || undefined,
    };
    const res = await fetch(`/api/consultations/${visitId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: { message?: string } };
      setError(json.error?.message ?? "Failed to save vitals.");
    } else {
      setBpSystolic("");
      setBpDiastolic("");
      setPulseRate("");
      setTemperatureC("");
      setWeightKg("");
      setHeightCm("");
      setSpo2("");
      setRespiratoryRate("");
      setNotes("");
      onSaved();
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-900">Record vitals</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <input value={bpSystolic} onChange={(e) => setBpSystolic(e.target.value)} type="number" placeholder="BP Sys (mmHg)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={bpDiastolic} onChange={(e) => setBpDiastolic(e.target.value)} type="number" placeholder="BP Dia (mmHg)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={pulseRate} onChange={(e) => setPulseRate(e.target.value)} type="number" placeholder="Pulse (bpm)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={temperatureC} onChange={(e) => setTemperatureC(e.target.value)} type="number" step="0.1" placeholder="Temp (°C)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={weightKg} onChange={(e) => setWeightKg(e.target.value)} type="number" step="0.1" placeholder="Weight (kg)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={heightCm} onChange={(e) => setHeightCm(e.target.value)} type="number" step="0.1" placeholder="Height (cm)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={spo2} onChange={(e) => setSpo2(e.target.value)} type="number" placeholder="SpO2 (%)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        <input value={respiratoryRate} onChange={(e) => setRespiratoryRate(e.target.value)} type="number" placeholder="RR (/min)" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
      </div>
      <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Vitals notes (optional)" className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <button type="submit" disabled={saving} className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60">
        {saving ? "Saving…" : "Save vitals measurement"}
      </button>
    </form>
  );
}
