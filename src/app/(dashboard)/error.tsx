"use client";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div role="alert" className="mx-auto max-w-xl rounded-xl border border-red-200 bg-white p-8"><h2 className="text-xl font-semibold">This page could not load</h2><p className="mt-2 text-slate-600">Please try again. If this keeps happening, contact your system administrator.</p><button onClick={reset} className="mt-5 rounded-lg bg-teal-700 px-4 py-2 text-white">Try again</button></div>;
}
