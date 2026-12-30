import type { Metadata } from "next";
import { BillingClient } from "@/modules/billing/components/billing-client";

export const metadata: Metadata = {
  title: "Billing",
};

export default function BillingPage() {
  return <BillingClient />;
}
