"use client";

import { useCallback, useEffect, useState } from "react";
import type { ResolvedTranslationBundle } from "@/modules/localization/services/translation-service";
import type {
  ClinicPrescriptionSettings,
  SupportedLanguageCode,
} from "@/modules/localization/types";
import { PrescriptionPrintView } from "@/modules/prescriptions/components/prescription-print-view";
import type { PrescriptionRecord } from "@/types/phase2";

interface PrescriptionApiResponse {
  prescription?: PrescriptionRecord;
  patient?: {
    fullName?: string;
    patientCode?: string;
    gender?: string | null;
    ageYears?: number | null;
  };
  error?: { message?: string };
}

export function PrescriptionDetailClient({ prescriptionId }: { prescriptionId: string }) {
  const [prescription, setPrescription] = useState<PrescriptionRecord | null>(null);
  const [patientName, setPatientName] = useState<string>("Patient");
  const [patientIdentifier, setPatientIdentifier] = useState<string | null>(null);
  const [patientAgeYears, setPatientAgeYears] = useState<number | null>(null);
  const [patientGender, setPatientGender] = useState<string | null>(null);
  const [bundle, setBundle] = useState<ResolvedTranslationBundle | null>(null);
  const [clinicSettings, setClinicSettings] = useState<ClinicPrescriptionSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/prescriptions/${encodeURIComponent(prescriptionId)}`);
      const json = (await res.json()) as PrescriptionApiResponse;
      if (!res.ok || !json.prescription) {
        throw new Error(json.error?.message ?? "Failed to load prescription.");
      }
      setPrescription(json.prescription);
      setPatientName(json.patient?.fullName ?? json.prescription.patientName ?? "Patient");
      setPatientIdentifier(json.patient?.patientCode ?? null);
      setPatientAgeYears(json.patient?.ageYears ?? null);
      setPatientGender(json.patient?.gender ?? null);

      const lang = (json.prescription.languageCode ?? "en") as SupportedLanguageCode;
      const [trRes, csRes] = await Promise.all([
        fetch(`/api/localization/translations/${encodeURIComponent(lang)}`),
        fetch("/api/clinic/prescription-settings"),
      ]);
      if (trRes.ok) {
        const trJson = (await trRes.json()) as { bundle?: ResolvedTranslationBundle };
        setBundle(trJson.bundle ?? null);
      }
      if (csRes.ok) {
        const csJson = (await csRes.json()) as { settings?: ClinicPrescriptionSettings };
        setClinicSettings(csJson.settings ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load prescription.");
    } finally {
      setLoading(false);
    }
  }, [prescriptionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function handleFinalize() {
    if (!window.confirm("Finalize this prescription? Finalized prescriptions cannot be silently altered.")) {
      return;
    }
    setFinalizing(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/prescriptions/${encodeURIComponent(prescriptionId)}`, {
        method: "POST",
      });
      const json = (await res.json()) as { prescription?: PrescriptionRecord; error?: { message?: string } };
      if (!res.ok || !json.prescription) {
        throw new Error(json.error?.message ?? "Failed to finalize prescription.");
      }
      setPrescription(json.prescription);
      setMessage("Prescription finalized successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to finalize prescription.");
    } finally {
      setFinalizing(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading prescription…
      </div>
    );
  }

  if (error && !prescription) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!prescription) return null;

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700 print:hidden">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700 print:hidden">
          {message}
        </div>
      )}
      {prescription.status === "DRAFT" && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 print:hidden">
          <span>This prescription is still a draft. Finalize it before dispensing or issuing to the patient.</span>
          <button
            type="button"
            disabled={finalizing}
            onClick={() => void handleFinalize()}
            className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60"
          >
            {finalizing ? "Finalizing…" : "Finalize Prescription"}
          </button>
        </div>
      )}
      <PrescriptionPrintView
        prescription={prescription}
        patientName={patientName}
        patientIdentifier={patientIdentifier}
        patientAgeYears={patientAgeYears}
        patientGender={patientGender}
        translations={bundle?.translations}
        clinicSettings={clinicSettings}
        missingTranslationKeys={bundle?.missingKeys ?? []}
        reviewRequiredKeys={bundle?.reviewRequiredKeys ?? []}
      />
    </div>
  );
}
