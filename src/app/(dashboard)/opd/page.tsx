import type { Metadata } from "next";
import { OpdQueueClient } from "@/modules/opd/components/opd-queue-client";

export const metadata: Metadata = {
  title: "OPD & Tokens",
};

export default function OpdPage() {
  return <OpdQueueClient />;
}
