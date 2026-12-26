import type { Metadata } from "next";
import { BillingManager } from "@/modules/billing/components/billing-manager";

export const metadata: Metadata = { title: "Billing" };

export default function BillingPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">BILLING &amp; PAYMENTS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Invoices &amp; Payments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Generate consultation and medicine invoices with exact integer-paise arithmetic and record cash or UPI payments.
        </p>
      </div>
      <BillingManager />
    </div>
  );
}
