import type { Metadata } from "next";
import { AdmissionNewClient } from "@/modules/ipd/components/admission-new-client";

export const metadata: Metadata = { title: "New IPD Admission" };

export default function IpdAdmissionNewPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IN-PATIENT ADMISSION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Admit Patient</h1>
        <p className="mt-1 text-sm text-slate-500">
          Allocate an available bed and generate a unique IPD admission number atomically.
        </p>
      </div>
      <AdmissionNewClient />
    </div>
  );
}
