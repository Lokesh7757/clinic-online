"use client";

import { useState } from "react";
import type { PrescriptionRecord, StockBatchRecord } from "@/types/phase2";

interface BatchChoice {
  batchId: string;
  quantityDispensed: string;
}

export function DispensingClient() {
  const [prescriptionId, setPrescriptionId] = useState("");
  const [prescription, setPrescription] = useState<PrescriptionRecord | null>(null);
  const [patientName, setPatientName] = useState("");
  const [batches, setBatches] = useState<StockBatchRecord[]>([]);
  const [fulfillmentType, setFulfillmentType] = useState<"IN_CLINIC" | "EXTERNAL">("IN_CLINIC");
  const [choices, setChoices] = useState<Record<string, BatchChoice>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!prescriptionId.trim()) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    setPrescription(null);
    try {
      const [rxRes, batchRes] = await Promise.all([
        fetch(`/api/prescriptions/${encodeURIComponent(prescriptionId.trim())}`),
        fetch("/api/inventory/batches"),
      ]);
      const rxJson = (await rxRes.json()) as {
        prescription?: PrescriptionRecord;
        patient?: { fullName?: string };
        error?: { message?: string };
      };
      if (!rxRes.ok || !rxJson.prescription) {
        throw new Error(rxJson.error?.message ?? "Prescription not found.");
      }
      const batchJson = (await batchRes.json()) as { batches?: StockBatchRecord[] };
      const allBatches = batchJson.batches ?? [];

      setPrescription(rxJson.prescription);
      setPatientName(rxJson.patient?.fullName ?? rxJson.prescription.patientName ?? "Patient");
      setBatches(allBatches);
      setFulfillmentType(rxJson.prescription.fulfillmentType === "EXTERNAL" ? "EXTERNAL" : "IN_CLINIC");

      const initial: Record<string, BatchChoice> = {};
      for (const item of rxJson.prescription.items) {
        initial[item.id] = {
          batchId: "",
          quantityDispensed: String(item.quantity),
        };
      }
      setChoices(initial);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load prescription.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDispense(e: React.FormEvent) {
    e.preventDefault();
    if (!prescription) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const items =
        fulfillmentType === "EXTERNAL"
          ? []
          : prescription.items
              .filter((item) => item.medicineId && choices[item.id]?.batchId)
              .map((item) => ({
                prescriptionItemId: item.id,
                medicineId: item.medicineId as string,
                batchId: choices[item.id].batchId,
                quantityDispensed: Number(choices[item.id].quantityDispensed),
              }));

      if (fulfillmentType === "IN_CLINIC" && items.length === 0) {
        throw new Error("Select at least one medicine batch for in-clinic dispensing.");
      }

      const res = await fetch("/api/dispensing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prescriptionId: prescription.id,
          fulfillmentType,
          items,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Dispensing failed.");
      }
      setMessage(
        fulfillmentType === "EXTERNAL"
          ? "Recorded external pharmacy fulfillment without deducting stock."
          : "In-clinic dispensing completed and stock deducted atomically.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dispensing failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleLookup}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-5"
      >
        <label className="min-w-[260px] flex-1 text-xs font-medium text-slate-600">
          Prescription ID (UUID)
          <input
            type="text"
            required
            value={prescriptionId}
            onChange={(e) => setPrescriptionId(e.target.value)}
            placeholder="Paste finalized prescription UUID…"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {loading ? "Loading…" : "Load Prescription"}
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {prescription && (
        <form
          onSubmit={handleDispense}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{patientName}</h2>
              <p className="text-xs text-slate-500">
                Status: {prescription.status} · {prescription.items.length} prescribed item(s)
              </p>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name="fulfillmentType"
                  checked={fulfillmentType === "IN_CLINIC"}
                  onChange={() => setFulfillmentType("IN_CLINIC")}
                />
                In-Clinic (Deduct Stock)
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name="fulfillmentType"
                  checked={fulfillmentType === "EXTERNAL"}
                  onChange={() => setFulfillmentType("EXTERNAL")}
                />
                External Pharmacy (No Deduction)
              </label>
            </div>
          </div>

          {fulfillmentType === "IN_CLINIC" ? (
            <div className="space-y-3">
              {prescription.items.map((item) => {
                const eligibleBatches = batches.filter(
                  (b) => b.medicineId === item.medicineId && b.availableQuantity > 0,
                );
                const selected = choices[item.id] ?? {
                  batchId: "",
                  quantityDispensed: String(item.quantity),
                };
                return (
                  <div
                    key={item.id}
                    className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {item.medicineNameSnapshot}
                        {item.strengthSnapshot ? ` ${item.strengthSnapshot}` : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.dosageFormSnapshot} · Prescribed qty: {item.quantity}
                      </p>
                    </div>
                    <label className="text-xs font-medium text-slate-600">
                      Batch
                      <select
                        value={selected.batchId}
                        onChange={(e) =>
                          setChoices((prev) => ({
                            ...prev,
                            [item.id]: { ...selected, batchId: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                      >
                        <option value="">Select batch…</option>
                        {eligibleBatches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batchNumber} (Exp: {b.expiryDate}, Avail: {b.availableQuantity})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      Dispense Qty
                      <input
                        type="number"
                        min="1"
                        max="100000"
                        value={selected.quantityDispensed}
                        onChange={(e) =>
                          setChoices((prev) => ({
                            ...prev,
                            [item.id]: { ...selected, quantityDispensed: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              External pharmacy fulfillment will be recorded on this prescription without touching
              clinic stock batches.
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? "Processing…" : "Confirm Fulfillment"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
