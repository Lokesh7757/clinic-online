import type { Metadata } from "next";
import { PatientsClient } from "@/modules/patients/components/patients-client";

export const metadata: Metadata = {
  title: "Patients",
};

export default function PatientsPage() {
  return <PatientsClient />;
}
