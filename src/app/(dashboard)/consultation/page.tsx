import { Suspense } from "react";
import type { Metadata } from "next";
import { ConsultationClient } from "@/modules/consultation/components/consultation-client";

export const metadata: Metadata = {
  title: "Consultation",
};

export default function ConsultationPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading consultation workspace...</p>}>
      <ConsultationClient />
    </Suspense>
  );
}
