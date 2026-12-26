import type { Metadata } from "next";
import { IpdDashboardClient } from "@/modules/ipd/components/ipd-dashboard-client";

export const metadata: Metadata = { title: "IPD Dashboard" };

export default function IpdPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IN-PATIENT DEPARTMENT</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor current admissions, bed occupancy, scheduled and missed doses, pending discharges, and IPD balances.
        </p>
      </div>
      <IpdDashboardClient />
    </div>
  );
}
