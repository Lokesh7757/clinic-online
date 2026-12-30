import type { Metadata } from "next";
import { ClinicalMasterManager } from "@/modules/masters/components/clinical-master-manager";

export const metadata: Metadata = { title: "Symptoms" };

export default function SymptomsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">CLINICAL MASTER</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Symptom Master</h1>
        <p className="mt-1 text-sm text-slate-500">
          Standardized presenting complaints and symptoms for consultation entry.
        </p>
      </div>
      <ClinicalMasterManager kind="symptoms" />
    </div>
  );
}
