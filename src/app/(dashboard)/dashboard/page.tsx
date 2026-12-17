import type { Metadata } from "next";
export const metadata: Metadata = { title: "Dashboard" };

const cards = [["Today's visits", "—", "Patient queue"], ["Waiting", "—", "Ready for consultation"], ["Pending invoices", "—", "Awaiting payment"], ["Low stock", "—", "Items to review"]];

export default function DashboardPage() {
  return <div className="mx-auto max-w-7xl">
    <div className="mb-8"><p className="text-sm font-medium text-teal-700">OVERVIEW</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Good day</h1><p className="mt-2 text-slate-500">Your clinic activity will appear here as modules are connected.</p></div>
    <section aria-label="Clinic summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([title, value, note]) => <article key={title} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{title}</p><p className="mt-3 text-3xl font-semibold">{value}</p><p className="mt-2 text-sm text-slate-400">{note}</p></article>)}</section>
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">OPD queue</h2><p className="mt-2 text-sm text-slate-500">No visits to show yet. Patient and token workflows are ready for implementation.</p></section>
  </div>;
}
