import type { Metadata } from "next";
import { DiagnosticsClient } from "@/modules/system/components/diagnostics-client";

export const metadata: Metadata = { title: "Diagnostics" };

export default function DiagnosticsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <DiagnosticsClient />
    </div>
  );
}
