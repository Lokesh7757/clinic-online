import type { Metadata } from "next";
import { LanguageSettingsClient } from "@/modules/localization/components/language-settings-client";

export const metadata: Metadata = { title: "Language Settings" };

export default function LanguageSettingsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">LOCALIZATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Prescription Languages</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enable or disable languages for new prescriptions. English remains the default fallback,
          and historical prescriptions stay viewable and printable regardless of this setting.
        </p>
      </div>
      <LanguageSettingsClient />
    </div>
  );
}
