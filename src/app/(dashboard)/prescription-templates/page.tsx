import type { Metadata } from "next";
import { TemplatesListClient } from "@/modules/localization/components/templates-list-client";

export const metadata: Metadata = { title: "Prescription Templates" };

export default function PrescriptionTemplatesPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">PRESCRIPTION TEMPLATES</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Reusable Prescription Templates
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage doctor-owned and clinic-wide prescription starting points. Applying a template
          populates editable fields and never auto-finalizes a prescription.
        </p>
      </div>
      <TemplatesListClient />
    </div>
  );
}
