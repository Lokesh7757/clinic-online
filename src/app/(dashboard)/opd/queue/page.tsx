import type { Metadata } from "next";
import { OpdQueueBoard } from "@/modules/opd/components/opd-queue";

export const metadata: Metadata = { title: "OPD Queue" };

export default function OpdQueuePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">DAILY WORKFLOW</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">OPD Waiting Queue</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage daily tokens, start consultations, complete visits, or cancel with a reason.
        </p>
      </div>
      <OpdQueueBoard />
    </div>
  );
}
