import type { Metadata } from "next";
import { PatientList } from "@/modules/patients/components/patient-list";

export const metadata: Metadata = { title: "Patients" };

export default function PatientsPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">PATIENT RECORDS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Patients</h1>
        <p className="mt-1 text-sm text-slate-500">
          Search, filter, and open patient profiles scoped to your clinic and access policy.
        </p>
      </div>
      <PatientList />
    </div>
  );
}
