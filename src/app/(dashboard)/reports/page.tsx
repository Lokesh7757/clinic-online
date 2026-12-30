import type { Metadata } from "next";
import { ReportsClient } from "@/modules/reports/components/reports-client";

export const metadata: Metadata = {
  title: "Reports",
};

export default function ReportsPage() {
  return <ReportsClient />;
}
