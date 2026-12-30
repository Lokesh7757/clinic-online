"use client";

import { useCallback, useEffect, useState } from "react";
import type { InvoiceRecord, PaymentMethod } from "@/types/phase2";

interface InvoiceApiResponse {
  invoice?: InvoiceRecord;
  patient?: { fullName?: string; phone?: string };
  error?: { message?: string };
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function InvoiceDetailClient({ invoiceId }: { invoiceId: string }) {
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [patientName, setPatientName] = useState("Patient");
  const [patientPhone, setPatientPhone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [transactionReference, setTransactionReference] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/billing/invoices/${encodeURIComponent(invoiceId)}`);
      const json = (await res.json()) as InvoiceApiResponse;
      if (!res.ok || !json.invoice) {
        throw new Error(json.error?.message ?? "Failed to load invoice.");
      }
      setInvoice(json.invoice);
      setPatientName(json.patient?.fullName ?? json.invoice.patientName ?? "Patient");
      setPatientPhone(json.patient?.phone ?? null);
      if (json.invoice.outstandingAmount > 0) {
        setPaymentAmount(json.invoice.outstandingAmount.toFixed(2));
      } else {
        setPaymentAmount("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load invoice.");
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/billing/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: invoice.id,
          amount: Number(paymentAmount),
          paymentMethod,
          transactionReference: transactionReference.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Failed to record payment.");
      }
      setMessage("Payment recorded successfully.");
      setTransactionReference("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record payment.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading invoice…
      </div>
    );
  }

  if (error && !invoice) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!invoice) return null;

  return (
    <div className="space-y-5">
      <div className="flex justify-end print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Print Receipt
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700 print:hidden">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700 print:hidden">
          {message}
        </div>
      )}

      <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Payment Receipt
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">{invoice.invoiceNumber}</h2>
            <p className="mt-1 text-sm text-slate-600">
              Patient: <span className="font-medium text-slate-900">{patientName}</span>
              {patientPhone ? ` · ${patientPhone}` : ""}
            </p>
          </div>
          <div className="text-right text-sm text-slate-600">
            <p>
              Date: {new Date(invoice.createdAt).toLocaleDateString("en-IN")}
            </p>
            <span
              className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                invoice.status === "PAID"
                  ? "bg-emerald-100 text-emerald-800"
                  : invoice.status === "PARTIALLY_PAID"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-700"
              }`}
            >
              {invoice.status}
            </span>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Description</th>
                <th className="py-2 pr-4 text-right">Qty</th>
                <th className="py-2 pr-4 text-right">Unit Price</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.consultationFee > 0 && (
                <tr>
                  <td className="py-2 pr-4 text-slate-800">Consultation Fee</td>
                  <td className="py-2 pr-4 text-right text-slate-600">1</td>
                  <td className="py-2 pr-4 text-right text-slate-600">{formatInr(invoice.consultationFee)}</td>
                  <td className="py-2 text-right font-medium text-slate-900">{formatInr(invoice.consultationFee)}</td>
                </tr>
              )}
              {invoice.lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-2 pr-4 text-slate-800">{line.description}</td>
                  <td className="py-2 pr-4 text-right text-slate-600">{line.quantity}</td>
                  <td className="py-2 pr-4 text-right text-slate-600">{formatInr(line.unitPrice)}</td>
                  <td className="py-2 text-right font-medium text-slate-900">{formatInr(line.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 ml-auto max-w-xs space-y-1.5 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Medicine Total</span>
            <span>{formatInr(invoice.medicineAmount)}</span>
          </div>
          {invoice.discountAmount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span>−{formatInr(invoice.discountAmount)}</span>
            </div>
          )}
          {invoice.taxAmount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Tax</span>
              <span>{formatInr(invoice.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
            <span>Total</span>
            <span>{formatInr(invoice.totalAmount)}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>Paid</span>
            <span>{formatInr(invoice.paidAmount)}</span>
          </div>
          <div className="flex justify-between font-semibold text-amber-700">
            <span>Outstanding</span>
            <span>{formatInr(invoice.outstandingAmount)}</span>
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Payment History</h3>
          {!invoice.payments || invoice.payments.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 uppercase text-slate-500">
                    <th className="py-1.5 pr-4">Date</th>
                    <th className="py-1.5 pr-4">Method</th>
                    <th className="py-1.5 pr-4">Reference</th>
                    <th className="py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-1.5 pr-4 text-slate-600">
                        {new Date(p.paymentDate).toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5 pr-4 font-medium text-slate-800">{p.paymentMethod}</td>
                      <td className="py-1.5 pr-4 text-slate-600">{p.transactionReference ?? "-"}</td>
                      <td className="py-1.5 text-right font-medium text-emerald-700">
                        {formatInr(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </article>

      {invoice.outstandingAmount > 0 && (
        <form
          onSubmit={handleRecordPayment}
          className="rounded-xl border border-slate-200 bg-white p-5 print:hidden"
        >
          <h3 className="text-sm font-semibold text-slate-900">Record Payment</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className="text-xs font-medium text-slate-600">
              Amount (INR)
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={invoice.outstandingAmount}
                required
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Method
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 sm:col-span-2">
              Reference (Optional)
              <input
                type="text"
                maxLength={120}
                value={transactionReference}
                onChange={(e) => setTransactionReference(e.target.value)}
                placeholder="UPI ref / receipt note"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? "Saving…" : "Record Payment"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
