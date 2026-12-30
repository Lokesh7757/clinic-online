import type { Metadata } from "next";
import { AdmissionsListClient } from "@/modules/ipd/components/admissions-list-client";

export const metadata: Metadata = { title: "IPD Transfers" };

export default function IpdTransfersPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">BED TRANSFERS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Patient Transfers</h1>
        <p className="mt-1 text-sm text-slate-500">
          Open an active admission to perform atomic ward and bed transfers with transfer history.
        </p>
      </div>
      <AdmissionsListClient initialStatus="ADMITTED" />
    </div>
  );
}
