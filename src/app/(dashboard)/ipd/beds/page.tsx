import type { Metadata } from "next";
import { WardsBedsClient } from "@/modules/ipd/components/wards-beds-client";

export const metadata: Metadata = { title: "IPD Beds" };

export default function IpdBedsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IPD CONFIGURATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Bed Management</h1>
        <p className="mt-1 text-sm text-slate-500">
          View available, occupied, and maintenance beds across all wards.
        </p>
      </div>
      <WardsBedsClient mode="beds" />
    </div>
  );
}
