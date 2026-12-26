import type { Metadata } from "next";
import { PrescriptionDetailClient } from "@/modules/prescriptions/components/prescription-detail-client";

export const metadata: Metadata = { title: "Prescription" };

export default async function PrescriptionDetailPage({
  params,
}: {
  params: Promise<{ prescriptionId: string }>;
}) {
  const { prescriptionId } = await params;
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="print:hidden">
        <p className="text-sm font-medium text-teal-700">PRESCRIPTION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Prescription Preview &amp; Print</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review immutable medicine snapshots, finalize drafts, and print an A4 prescription.
        </p>
      </div>
      <PrescriptionDetailClient prescriptionId={prescriptionId} />
    </div>
  );
}
