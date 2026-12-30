import type { Metadata } from "next";
import { InvoiceDetailClient } from "@/modules/billing/components/invoice-detail-client";

export const metadata: Metadata = { title: "Invoice Detail" };

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="print:hidden">
        <p className="text-sm font-medium text-teal-700">INVOICE RECEIPT</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Invoice Detail</h1>
        <p className="mt-1 text-sm text-slate-500">
          View invoice breakdown, payment history, record cash or UPI payments, and print the receipt.
        </p>
      </div>
      <InvoiceDetailClient invoiceId={invoiceId} />
    </div>
  );
}
