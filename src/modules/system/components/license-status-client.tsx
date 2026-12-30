"use client";

import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";

interface LicensingStatusPayload {
  state: string;
  cloudServiceConfigured: boolean;
  publicKeyConfigured: boolean;
  verificationAlgorithm: string;
  offlineGraceDays: number;
  expiryMode: string;
  deviceIdentifierPreview: string;
  patientDataShared: boolean;
  notes: string;
}

export function LicenseStatusClient() {
  const [data, setData] = useState<LicensingStatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/system/licensing", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) setError(json?.error?.message ?? "Licensing status requires admin access.");
        else setData(json as LicensingStatusPayload);
      } catch {
        setError("Network error while checking licensing configuration.");
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
        Loading licensing configuration…
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <KeyRound size={16} className="text-teal-700" /> Local Licensing State
        </div>
        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          {data.state}
        </span>
      </div>
      <dl className="grid gap-3 md:grid-cols-2 text-xs">
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Verification Algorithm</dt>
          <dd className="mt-1 font-semibold text-slate-900">{data.verificationAlgorithm}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Device Identifier</dt>
          <dd className="mt-1 font-mono font-semibold text-slate-900">
            {data.deviceIdentifierPreview}
          </dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Offline Grace Period</dt>
          <dd className="mt-1 font-semibold text-slate-900">{data.offlineGraceDays} days</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Expiry Policy</dt>
          <dd className="mt-1 font-semibold text-slate-900">{data.expiryMode}</dd>
        </div>
      </dl>
      <p className="flex items-center gap-2 text-xs text-emerald-700">
        <ShieldCheck size={14} /> Patient clinical data shared with cloud licensing:{" "}
        <strong>{data.patientDataShared ? "Yes" : "Never (false)"}</strong>
      </p>
      <p className="text-xs text-slate-500">{data.notes}</p>
    </section>
  );
}
