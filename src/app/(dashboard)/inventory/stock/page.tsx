import type { Metadata } from "next";
import { InventoryManager } from "@/modules/inventory/components/inventory-manager";

export const metadata: Metadata = { title: "Inventory Stock" };

export default function InventoryStockPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">INVENTORY</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Stock Batches &amp; Adjustments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Add medicine stock batches, track near-expiry and low-stock items, and record reasoned adjustments.
        </p>
      </div>
      <InventoryManager />
    </div>
  );
}
