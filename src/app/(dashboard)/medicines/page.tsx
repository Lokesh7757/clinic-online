import type { Metadata } from "next";
import { MedicinesManager } from "@/modules/masters/components/medicines-manager";

export const metadata: Metadata = { title: "Medicines" };

export default function MedicinesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">MASTER DATA</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Medicine Master</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage medicines linked to active manufacturers, dosage forms, and low-stock thresholds.
        </p>
      </div>
      <MedicinesManager />
    </div>
  );
}
