import type { Metadata } from "next";
import { CompaniesManager } from "@/modules/masters/components/companies-manager";

export const metadata: Metadata = { title: "Companies" };

export default function CompaniesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">MASTER DATA</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Company Master</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage pharmaceutical manufacturers. Deactivating a company prevents linking it to new medicines.
        </p>
      </div>
      <CompaniesManager />
    </div>
  );
}
