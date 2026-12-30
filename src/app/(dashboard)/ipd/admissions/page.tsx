import type { Metadata } from "next";
import { AdmissionsListClient } from "@/modules/ipd/components/admissions-list-client";

export const metadata: Metadata = { title: "IPD Admissions" };

export default function IpdAdmissionsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IN-PATIENT DEPARTMENT</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Admissions</h1>
        <p className="mt-1 text-sm text-slate-500">
          View active, discharged, and cancelled inpatient admissions scoped by doctor access.
        </p>
      </div>
      <AdmissionsListClient />
    </div>
  );
}
