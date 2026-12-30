import type { Metadata } from "next";
import { TranslationsManagerClient } from "@/modules/localization/components/translations-manager-client";

export const metadata: Metadata = { title: "Translation Management" };

export default function TranslationsSettingsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">LOCALIZATION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Translation Management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage prescription labels for English, Hindi, Marathi, and Kannada with versioned
          revision history and medical review tracking. Medicine names, dosages, and numbers are
          never auto-translated.
        </p>
      </div>
      <TranslationsManagerClient />
    </div>
  );
}
