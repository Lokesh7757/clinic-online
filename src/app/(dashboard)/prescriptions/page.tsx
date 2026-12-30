import { Suspense } from "react";
import type { Metadata } from "next";
import { PrescriptionsClient } from "@/modules/prescriptions/components/prescriptions-client";

export const metadata: Metadata = {
  title: "Prescriptions",
};

export default function PrescriptionsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading prescriptions...</p>}>
      <PrescriptionsClient />
    </Suspense>
  );
}
