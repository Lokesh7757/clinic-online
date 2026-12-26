import type { Metadata } from "next";
import { PatientProfile } from "@/modules/patients/components/patient-profile";

export const metadata: Metadata = { title: "Patient Profile" };

export default async function PatientProfilePage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}) {
  const { patientId } = await params;
  return (
    <div className="mx-auto max-w-6xl">
      <PatientProfile patientId={patientId} />
    </div>
  );
}
