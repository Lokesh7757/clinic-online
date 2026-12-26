import type { Metadata } from "next";
import { StockMovementsClient } from "@/modules/inventory/components/stock-movements-client";

export const metadata: Metadata = { title: "Stock Movements" };

export default function InventoryMovementsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">INVENTORY AUDIT</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Stock Movement History</h1>
        <p className="mt-1 text-sm text-slate-500">
          Immutable ledger of every receipt, in-clinic dispensing, write-off, return, and reasoned adjustment.
        </p>
      </div>
      <StockMovementsClient />
    </div>
  );
}
