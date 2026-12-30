import type { Metadata } from "next";
import { AdmissionWorkspaceClient } from "@/modules/ipd/components/admission-workspace-client";

export const metadata: Metadata = { title: "IPD Admission Workspace" };

export default async function IpdAdmissionDetailPage({
  params,
}: {
  params: Promise<{ admissionId: string }>;
}) {
  const { admissionId } = await params;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">IN-PATIENT WORKSPACE</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Admission Workspace</h1>
      </div>
      <AdmissionWorkspaceClient admissionId={admissionId} />
    </div>
  );
}
