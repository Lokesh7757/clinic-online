import type { Metadata } from "next";
import { MastersClient } from "@/modules/masters/components/masters-client";

export const metadata: Metadata = {
  title: "Masters Management",
};

export default function MastersPage() {
  return <MastersClient />;
}
