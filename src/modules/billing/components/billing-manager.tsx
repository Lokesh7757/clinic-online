"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { InvoiceRecord, PaymentMethod } from "@/types/phase2";

export function BillingManager() {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/billing/invoices");
    const json = (await res.json()) as { invoices?: InvoiceRecord[]; error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Failed to load invoices.");
    else setInvoices(json.invoices ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function recordPayment(inv: InvoiceRecord, method: PaymentMethod) {
    const raw = window.prompt(`Enter ${method} payment amount (max ₹${inv.outstandingAmount.toFixed(2)}):`);
    if (!raw || Number(raw) <= 0) return;
    const ref = method === "UPI" ? window.prompt("UPI transaction reference (optional):") ?? undefined : undefined;
    const res = await fetch("/api/billing/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId: inv.id,
        amount: Number(raw),
        paymentMethod: method,
        transactionReference: ref,
      }),
    });
    const json = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) setError(json.error?.message ?? "Payment failed.");
    else {
      setMessage(`Recorded ${method} payment of ₹${Number(raw).toFixed(2)}.`);
      await load();
    }
  }

  return (
    <div className="space-y-4">
      {message && <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Outstanding</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">Loading invoices…</td></tr>
            ) : invoices.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No invoices generated yet.</td></tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium">
                    <Link href={`/billing/${inv.id}`} className="text-teal-700 hover:underline">{inv.invoiceNumber}</Link>
                  </td>
                  <td className="px-4 py-3">{inv.patientName ?? inv.patientId}</td>
                  <td className="px-4 py-3">₹{inv.totalAmount.toFixed(2)}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">₹{inv.outstandingAmount.toFixed(2)}</td>
                  <td className="px-4 py-3 text-xs">{inv.status}</td>
                  <td className="space-x-2 px-4 py-3 text-right">
                    {inv.outstandingAmount > 0 && (
                      <>
                        <button type="button" onClick={() => void recordPayment(inv, "CASH")} className="text-xs font-medium text-emerald-700 hover:underline">Cash</button>
                        <button type="button" onClick={() => void recordPayment(inv, "UPI")} className="text-xs font-medium text-blue-700 hover:underline">UPI</button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
