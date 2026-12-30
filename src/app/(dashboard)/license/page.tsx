import type { Metadata } from "next";
import { LicenseStatusClient } from "@/modules/system/components/license-status-client";

export const metadata: Metadata = { title: "License & Subscription" };

export default function LicensePage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">LICENSING BOUNDARY</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">License &amp; Subscription</h1>
        <p className="mt-1 text-sm text-slate-500">
          The local clinic app verifies Ed25519-signed license envelopes issued by the separate
          Cloud Licensing Service. No patient data is ever sent to the licensing service.
        </p>
      </div>
      <LicenseStatusClient />
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <p className="font-semibold">Cloud Licensing Service Isolation</p>
        <p className="mt-1">
          Set <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">LICENSE_SERVICE_URL</code>{" "}
          and{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">LICENSE_PUBLIC_KEY_PEM</code>{" "}
          after deploying the separate licensing service. Local boolean license bypasses and fake
          production licenses are disabled by design.
        </p>
      </section>
    </div>
  );
}
