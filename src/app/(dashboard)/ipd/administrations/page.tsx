import type { Metadata } from "next";
import { AdmissionsListClient } from "@/modules/ipd/components/admissions-list-client";

export const metadata: Metadata = { title: "Medication Administration (MAR)" };

export default function IpdAdministrationsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">MEDICATION ADMINISTRATION RECORD</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Administrations (MAR)</h1>
        <p className="mt-1 text-sm text-slate-500">
          Open an inpatient admission to record administered, missed, held, or refused doses with audit reasons.
        </p>
      </div>
      <AdmissionsListClient initialStatus="UNDER_TREATMENT" />
    </div>
  );
}
