import type { Metadata } from "next";
import { SystemStatusClient } from "@/modules/system/components/system-status-client";

export const metadata: Metadata = { title: "System & Database Status" };

export default function SystemStatusPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <SystemStatusClient />
    </div>
  );
}
