import { Suspense } from "react";
import type { Metadata } from "next";
import { AdvancedBillingClient } from "@/modules/billing/components/advanced-billing-client";

export const metadata: Metadata = {
  title: "Advanced Billing & Cash Closing",
};

export default function AdvancedBillingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading advanced billing...</p>}>
      <AdvancedBillingClient />
    </Suspense>
  );
}
