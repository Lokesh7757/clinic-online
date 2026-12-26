import type { Metadata } from "next";
import { AdmissionsListClient } from "@/modules/ipd/components/admissions-list-client";

export const metadata: Metadata = { title: "IPD Billing" };

export default function IpdBillingPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IN-PATIENT BILLING</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">IPD Billing &amp; Charges</h1>
        <p className="mt-1 text-sm text-slate-500">
          Open an admission workspace to manage daily bed charges, nursing fees, discounts, and invoices using integer-paise math.
        </p>
      </div>
      <AdmissionsListClient />
    </div>
  );
}
