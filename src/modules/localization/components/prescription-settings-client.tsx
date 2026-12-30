"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PRINT_CONFIG } from "@/modules/localization/config/languages";
import type { ClinicPrescriptionSettings } from "@/modules/localization/types";

export function PrescriptionSettingsClient() {
  const [settings, setSettings] = useState<ClinicPrescriptionSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/clinic/prescription-settings");
      const json = (await res.json()) as {
        settings?: ClinicPrescriptionSettings;
        error?: { message?: string };
      };
      if (!res.ok || !json.settings) {
        throw new Error(json.error?.message ?? "Failed to load prescription settings.");
      }
      setSettings(json.settings);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load prescription settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function updateField<K extends keyof ClinicPrescriptionSettings>(
    key: K,
    value: ClinicPrescriptionSettings[K],
  ) {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
    setDirty(true);
    setMessage(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/clinic/prescription-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicDisplayName: settings.clinicDisplayName,
          clinicAddress: settings.clinicAddress ?? "",
          clinicPhone: settings.clinicPhone ?? "",
          clinicEmail: settings.clinicEmail ?? "",
          clinicRegistrationDetails: settings.clinicRegistrationDetails ?? "",
          headerText: settings.headerText ?? "",
          footerText: settings.footerText ?? "",
          doctorDisplayName: settings.doctorDisplayName ?? "",
          doctorQualifications: settings.doctorQualifications ?? "",
          doctorRegistrationNumber: settings.doctorRegistrationNumber ?? "",
          printConfig: settings.printConfig ?? DEFAULT_PRINT_CONFIG,
        }),
      });
      const json = (await res.json()) as {
        settings?: ClinicPrescriptionSettings;
        error?: { message?: string };
      };
      if (!res.ok || !json.settings) {
        throw new Error(json.error?.message ?? "Failed to save prescription settings.");
      }
      setSettings(json.settings);
      setDirty(false);
      setMessage(
        "Branding settings saved. Already finalized prescriptions preserve their original snapshots.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save prescription settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading prescription branding settings…
      </div>
    );
  }

  if (!settings) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error ?? "Unable to load settings."}
      </div>
    );
  }

  const pc = settings.printConfig ?? DEFAULT_PRINT_CONFIG;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {message}
          </div>
        )}
        {dirty && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            You have unsaved changes.
          </div>
        )}

        <h2 className="text-sm font-semibold text-slate-900">Clinic Branding</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
            Clinic Display Name *
            <input
              type="text"
              required
              value={settings.clinicDisplayName}
              onChange={(e) => updateField("clinicDisplayName", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
            Address
            <input
              type="text"
              value={settings.clinicAddress ?? ""}
              onChange={(e) => updateField("clinicAddress", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Phone
            <input
              type="text"
              value={settings.clinicPhone ?? ""}
              onChange={(e) => updateField("clinicPhone", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Email
            <input
              type="email"
              value={settings.clinicEmail ?? ""}
              onChange={(e) => updateField("clinicEmail", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
            Clinic Registration Details (Optional)
            <input
              type="text"
              value={settings.clinicRegistrationDetails ?? ""}
              onChange={(e) => updateField("clinicRegistrationDetails", e.target.value)}
              placeholder="Enter official registration number if applicable"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
            Header Tagline
            <input
              type="text"
              value={settings.headerText ?? ""}
              onChange={(e) => updateField("headerText", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
            Footer Note
            <input
              type="text"
              value={settings.footerText ?? ""}
              onChange={(e) => updateField("footerText", e.target.value)}
              placeholder="e.g. Clinic timings or emergency notice"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>

        <h2 className="border-t border-slate-100 pt-3 text-sm font-semibold text-slate-900">
          Doctor Display Details
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
            Doctor Display Name
            <input
              type="text"
              value={settings.doctorDisplayName ?? ""}
              onChange={(e) => updateField("doctorDisplayName", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Qualifications (user-entered)
            <input
              type="text"
              value={settings.doctorQualifications ?? ""}
              onChange={(e) => updateField("doctorQualifications", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Registration Number (user-entered)
            <input
              type="text"
              value={settings.doctorRegistrationNumber ?? ""}
              onChange={(e) => updateField("doctorRegistrationNumber", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>

        <h2 className="border-t border-slate-100 pt-3 text-sm font-semibold text-slate-900">
          A4 Print Configuration
        </h2>
        <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
          {(
            [
              ["showVitals", "Show Vitals"],
              ["showDiagnosis", "Show Diagnosis"],
              ["showTokenNumber", "Show Token No."],
              ["showDoctorSignature", "Show Signature Area"],
              ["showFooter", "Show Footer"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={pc[key]}
                onChange={(e) =>
                  updateField("printConfig", { ...pc, [key]: e.target.checked })
                }
              />
              {label}
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save Branding Settings"}
          </button>
        </div>
      </form>

      {/* Live Preview Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Live Header &amp; Footer Preview (A4)
        </p>
        <div className="rounded-lg border border-slate-200 p-5">
          <header className="flex items-start justify-between gap-4 border-b-2 border-teal-700 pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                {settings.clinicDisplayName || "Clinic Name"}
              </p>
              {settings.headerText && (
                <p className="text-xs italic text-slate-600">{settings.headerText}</p>
              )}
              {settings.clinicAddress && (
                <p className="text-xs text-slate-600">{settings.clinicAddress}</p>
              )}
              <p className="text-xs text-slate-500">
                {[settings.clinicPhone, settings.clinicEmail].filter(Boolean).join(" · ")}
              </p>
              {settings.clinicRegistrationDetails && (
                <p className="text-[11px] text-slate-500">
                  {settings.clinicRegistrationDetails}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase text-teal-700">PRESCRIPTION</p>
              <p className="text-base font-bold text-slate-900">
                {settings.doctorDisplayName || "Consulting Doctor"}
              </p>
              {settings.doctorQualifications && (
                <p className="text-xs text-slate-700">{settings.doctorQualifications}</p>
              )}
              {settings.doctorRegistrationNumber && (
                <p className="text-xs text-slate-500">
                  Reg. No.: {settings.doctorRegistrationNumber}
                </p>
              )}
            </div>
          </header>
          <div className="py-10 text-center text-xs text-slate-400">
            Rx medicine table, vitals, and diagnosis render here.
          </div>
          {pc.showDoctorSignature && (
            <div className="flex justify-end pb-4">
              <div className="w-40 border-t border-slate-400 pt-1 text-center text-[11px] text-slate-600">
                Doctor&apos;s Signature
              </div>
            </div>
          )}
          {pc.showFooter && settings.footerText && (
            <footer className="border-t border-slate-200 pt-2 text-center text-[11px] text-slate-500">
              {settings.footerText}
            </footer>
          )}
        </div>
      </section>
    </div>
  );
}
