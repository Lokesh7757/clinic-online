import { Suspense } from "react";
import type { Metadata } from "next";
import { DispensingClient } from "@/modules/dispensing/components/dispensing-client";

export const metadata: Metadata = {
  title: "Medicine Dispensing",
};

export default function DispensingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading medicine dispensing...</p>}>
      <DispensingClient />
    </Suspense>
  );
}
