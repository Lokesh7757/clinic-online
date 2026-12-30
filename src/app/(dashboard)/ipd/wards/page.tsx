import type { Metadata } from "next";
import { WardsBedsClient } from "@/modules/ipd/components/wards-beds-client";

export const metadata: Metadata = { title: "IPD Wards" };

export default function IpdWardsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IPD CONFIGURATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Ward Management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure inpatient wards, types, and default daily bed charges.
        </p>
      </div>
      <WardsBedsClient mode="wards" />
    </div>
  );
}
