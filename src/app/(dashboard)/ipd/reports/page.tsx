import type { Metadata } from "next";
import { IpdReportsClient } from "@/modules/ipd/components/ipd-reports-client";

export const metadata: Metadata = { title: "IPD Reports" };

export default function IpdReportsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IPD ANALYTICS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Bed occupancy, stay duration register, and scoped inpatient revenue.
        </p>
      </div>
      <IpdReportsClient />
    </div>
  );
}
