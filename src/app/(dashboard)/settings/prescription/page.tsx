import type { Metadata } from "next";
import { BrandingAssetsUploader } from "@/modules/localization/components/branding-assets-uploader";
import { PrescriptionSettingsClient } from "@/modules/localization/components/prescription-settings-client";

export const metadata: Metadata = { title: "Prescription Branding" };

export default function PrescriptionBrandingPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">PRINT CUSTOMIZATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">
          Clinic Prescription Branding &amp; A4 Print Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Customize clinic header, footer, doctor details, logo, signature, and A4 print options
          with a live preview. Already finalized prescriptions preserve their original snapshots.
        </p>
      </div>
      <BrandingAssetsUploader />
      <PrescriptionSettingsClient />
    </div>
  );
}
