import type { Metadata } from "next";
import { AdmissionsListClient } from "@/modules/ipd/components/admissions-list-client";

export const metadata: Metadata = { title: "IPD Medicine Orders" };

export default function IpdMedicineOrdersPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IN-PATIENT ORDERS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Medicine Orders</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select an active admission to manage recurring medicine orders, schedules, and discontinuations.
        </p>
      </div>
      <AdmissionsListClient initialStatus="ADMITTED" />
    </div>
  );
}
