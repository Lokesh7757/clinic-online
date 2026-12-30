import { Suspense } from "react";
import type { Metadata } from "next";
import { InventoryClient } from "@/modules/inventory/components/inventory-client";

export const metadata: Metadata = {
  title: "Medicine Inventory",
};

export default function InventoryPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading medicine inventory...</p>}>
      <InventoryClient />
    </Suspense>
  );
}
