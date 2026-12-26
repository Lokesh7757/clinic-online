import type { Metadata } from "next";
import { OpdNewForm } from "@/modules/opd/components/opd-new-form";

export const metadata: Metadata = { title: "New OPD Visit" };

export default function OpdNewPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">OPD REGISTRATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Register OPD Visit</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select a patient to issue the next atomic daily token number for the consulting doctor.
        </p>
      </div>
      <OpdNewForm />
    </div>
  );
}
