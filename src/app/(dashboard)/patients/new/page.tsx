import type { Metadata } from "next";
import { PatientRegistrationForm } from "@/modules/patients/components/patient-form";

export const metadata: Metadata = { title: "Add Patient" };

export default function NewPatientPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">PATIENT REGISTRATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Add new patient</h1>
        <p className="mt-1 text-sm text-slate-500">
          A unique clinic-scoped patient number is generated automatically. Potential duplicates are
          flagged before saving.
        </p>
      </div>
      <PatientRegistrationForm />
    </div>
  );
}
