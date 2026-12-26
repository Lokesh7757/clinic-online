import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">INVENTORY</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Medicine Inventory</h1>
        <p className="mt-1 text-sm text-slate-500">
          Batch-level stock tracking with expiry checks, low-stock thresholds, and non-negative
          transactional updates.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/inventory/stock" className="rounded-xl border border-slate-200 bg-white p-6 hover:border-teal-600">
          <h2 className="font-semibold text-slate-900">Stock Batches</h2>
          <p className="mt-1 text-sm text-slate-500">Add batches, filter expired/near-expiry, and adjust quantities.</p>
        </Link>
        <Link href="/inventory/movements" className="rounded-xl border border-slate-200 bg-white p-6 hover:border-teal-600">
          <h2 className="font-semibold text-slate-900">Stock Movements</h2>
          <p className="mt-1 text-sm text-slate-500">Audit trail of receipts, dispensings, and manual adjustments.</p>
        </Link>
      </div>
    </div>
  );
}
