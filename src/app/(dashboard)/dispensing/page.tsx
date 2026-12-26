import type { Metadata } from "next";
import { DispensingClient } from "@/modules/inventory/components/dispensing-client";

export const metadata: Metadata = { title: "Dispensing" };

export default function DispensingPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">PHARMACY WORKFLOW</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Medicine Dispensing</h1>
        <p className="mt-1 text-sm text-slate-500">
          Fulfill prescriptions via in-clinic stock batch deduction or mark them for external pharmacy fulfillment.
        </p>
      </div>
      <DispensingClient />
    </div>
  );
}
