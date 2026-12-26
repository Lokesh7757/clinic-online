import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "OPD & Tokens" };

export default function OpdPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">OUTPATIENT WORKFLOW</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">OPD &amp; Token Queue</h1>
        <p className="mt-1 text-sm text-slate-500">
          Register patients for today&apos;s OPD with atomic SQL Server daily tokens or manage the
          live waiting queue.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/opd/new" className="rounded-xl border border-slate-200 bg-white p-6 hover:border-teal-600">
          <h2 className="font-semibold text-slate-900">Register OPD Visit</h2>
          <p className="mt-1 text-sm text-slate-500">Generate a unique daily token for an existing patient.</p>
        </Link>
        <Link href="/opd/queue" className="rounded-xl border border-slate-200 bg-white p-6 hover:border-teal-600">
          <h2 className="font-semibold text-slate-900">Today&apos;s Queue</h2>
          <p className="mt-1 text-sm text-slate-500">View waiting, in-consultation, and completed visits.</p>
        </Link>
      </div>
    </div>
  );
}
