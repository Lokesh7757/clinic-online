import type { Metadata } from "next";
import { ConsultationWorkspace } from "@/modules/consultations/components/consultation-workspace";

export const metadata: Metadata = { title: "Consultation" };

export default async function ConsultationDetailPage({
  params,
}: {
  params: Promise<{ visitId: string }>;
}) {
  const { visitId } = await params;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">CONSULTATION WORKSPACE</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Patient Consultation</h1>
        <p className="mt-1 text-sm text-slate-500">
          Record vitals, symptoms, diagnoses, clinical notes, amendments, and prescriptions.
        </p>
      </div>
      <ConsultationWorkspace visitId={visitId} />
    </div>
  );
}
