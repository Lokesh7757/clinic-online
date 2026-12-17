import { notFound } from "next/navigation";

const modules: Record<string, { title: string; description: string }> = {
  patients: { title: "Patients", description: "Patient registration and longitudinal records." },
  opd: { title: "OPD & Tokens", description: "Daily outpatient visits and queue management." },
  consultation: { title: "Consultation", description: "Consultation notes, diagnoses, and vitals." },
  prescriptions: { title: "Prescriptions", description: "Prescription history and medicine instructions." },
  masters: { title: "Masters", description: "Clinic reference lists for diseases, symptoms, and medicines." },
  inventory: { title: "Medicine Inventory", description: "Medicine batches, stock movement, and expiry tracking." },
  billing: { title: "Billing", description: "Invoices, line items, and patient payments." },
  reports: { title: "Reports", description: "Operational and financial clinic reports." },
  settings: { title: "Settings", description: "Doctor profile and clinic preferences." },
};

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const content = modules[module];
  if (!content) notFound();
  return <div className="mx-auto max-w-5xl"><p className="text-sm font-medium text-teal-700">OPD WORKSPACE</p><h1 className="mt-1 text-3xl font-semibold">{content.title}</h1><p className="mt-2 text-slate-500">{content.description}</p><section className="mt-8 rounded-xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">Module setup</h2><p className="mt-2 text-sm text-slate-500">This area is ready for its workflow. No patient data is stored here yet.</p></section></div>;
}
