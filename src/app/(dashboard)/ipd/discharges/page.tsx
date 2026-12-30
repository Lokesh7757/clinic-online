import type { Metadata } from "next";
import { AdmissionsListClient } from "@/modules/ipd/components/admissions-list-client";

export const metadata: Metadata = { title: "IPD Discharges" };

export default function IpdDischargesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">DISCHARGE WORKFLOW</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Discharges</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review discharged admissions or complete discharge summaries and A4 printing.
        </p>
      </div>
      <AdmissionsListClient initialStatus="DISCHARGED" />
    </div>
  );
}
