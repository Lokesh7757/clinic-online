"use client";

import { getLanguageMetadata } from "@/modules/localization/config/languages";
import {
  mealTimingToTranslationKey,
  tLabel,
} from "@/modules/localization/services/translation-service";
import { getDefaultMapForLanguage } from "@/modules/localization/translations/defaults";
import type {
  ClinicPrescriptionSettings,
  PrescriptionLocalizationSnapshot,
  SupportedLanguageCode,
} from "@/modules/localization/types";
import type { PrescriptionRecord } from "@/types/phase2";

export interface PrescriptionPrintViewProps {
  prescription: PrescriptionRecord;
  patientName: string;
  patientIdentifier?: string | null;
  patientAgeYears?: number | null;
  patientGender?: string | null;
  tokenNumber?: number | null;
  vitalsSummary?: string | null;
  translations?: Record<string, string>;
  clinicSettings?: ClinicPrescriptionSettings | null;
  snapshot?: PrescriptionLocalizationSnapshot | null;
  missingTranslationKeys?: string[];
  reviewRequiredKeys?: string[];
}

export function PrescriptionPrintView({
  prescription,
  patientName,
  patientIdentifier,
  patientAgeYears,
  patientGender,
  tokenNumber,
  vitalsSummary,
  translations,
  clinicSettings,
  snapshot,
  missingTranslationKeys = [],
  reviewRequiredKeys = [],
}: PrescriptionPrintViewProps) {
  // Finalized prescriptions strictly prefer their immutable snapshot when present.
  const activeLang: SupportedLanguageCode =
    snapshot?.languageCode ??
    (prescription.languageCode as SupportedLanguageCode) ??
    "en";
  const langMeta = getLanguageMetadata(activeLang);

  const dict =
    snapshot?.translations ??
    translations ??
    getDefaultMapForLanguage(activeLang);

  const branding = snapshot?.clinicBrandingSnapshot ?? {
    clinicDisplayName: clinicSettings?.clinicDisplayName ?? "Clinic",
    clinicAddress: clinicSettings?.clinicAddress ?? null,
    clinicPhone: clinicSettings?.clinicPhone ?? null,
    clinicEmail: clinicSettings?.clinicEmail ?? null,
    clinicRegistrationDetails: clinicSettings?.clinicRegistrationDetails ?? null,
    headerText: clinicSettings?.headerText ?? null,
    footerText: clinicSettings?.footerText ?? null,
    logoStorageKey: clinicSettings?.logoStorageKey ?? null,
    signatureStorageKey: clinicSettings?.signatureStorageKey ?? null,
    printConfig: clinicSettings?.printConfig ?? {
      paperSize: "A4" as const,
      marginTopMm: 12,
      marginRightMm: 12,
      marginBottomMm: 12,
      marginLeftMm: 12,
      showLogo: true,
      showVitals: true,
      showDiagnosis: true,
      showTokenNumber: true,
      showDoctorSignature: true,
      showFooter: true,
      fontSizePt: 10,
    },
  };

  const doctorName =
    snapshot?.doctorSnapshot.displayName ??
    clinicSettings?.doctorDisplayName ??
    prescription.doctorName ??
    tLabel(dict, "doctor.label");
  const doctorQualifications =
    snapshot?.doctorSnapshot.qualifications ??
    clinicSettings?.doctorQualifications ??
    null;
  const doctorRegNo =
    snapshot?.doctorSnapshot.registrationNumber ??
    clinicSettings?.doctorRegistrationNumber ??
    null;

  const displayPatientName = snapshot?.patientSnapshot.fullName ?? patientName;
  const displayPatientId =
    snapshot?.patientSnapshot.identifier ?? patientIdentifier ?? null;
  const displayAge =
    snapshot?.patientSnapshot.ageYears ?? patientAgeYears ?? null;
  const displayGender =
    snapshot?.patientSnapshot.gender ?? patientGender ?? null;
  const displayToken =
    snapshot?.clinicalSnapshot.tokenNumber ?? tokenNumber ?? null;
  const displayVitals =
    snapshot?.clinicalSnapshot.vitalsSummary ?? vitalsSummary ?? null;
  const displayDiagnosis =
    snapshot?.clinicalSnapshot.diagnosisReference ??
    prescription.diagnosisReference ??
    null;
  const displayInstructions =
    snapshot?.clinicalSnapshot.generalInstructions ??
    prescription.generalInstructions ??
    null;
  const displayFollowUp =
    snapshot?.clinicalSnapshot.followUpDate ??
    prescription.followUpDate ??
    null;

  const activeMissing =
    snapshot?.missingTranslationKeys ?? missingTranslationKeys;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            Language: {langMeta.nativeName} ({langMeta.englishName})
          </span>
          {snapshot && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
              Immutable Snapshot
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          {tLabel(dict, "print.button", "Print A4 Prescription")}
        </button>
      </div>

      {activeMissing.length > 0 && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 print:hidden"
        >
          Some translations for {langMeta.englishName} fell back to English:{" "}
          {activeMissing.join(", ")}
        </div>
      )}

      {!snapshot && reviewRequiredKeys.length > 0 && activeLang !== "en" && (
        <div
          role="status"
          className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-800 print:hidden"
        >
          {langMeta.englishName} prescription labels are baseline drafts and should be
          reviewed by a qualified native-language medical reviewer in Settings → Translations.
        </div>
      )}

      <article
        lang={langMeta.locale}
        dir={langMeta.displayDirection}
        style={{
          fontFamily: langMeta.fontFamily,
          fontSize: `${branding.printConfig.fontSizePt}pt`,
        }}
        className="rx-print-document mx-auto max-w-[210mm] rounded-xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none"
      >
        {/* 1. Clinic Logo & Details + 2. Doctor Details */}
        <header className="rx-print-section flex flex-wrap items-start justify-between gap-4 border-b-2 border-teal-700 pb-4">
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              {branding.clinicDisplayName}
            </p>
            {branding.headerText && (
              <p className="text-xs italic text-slate-600">{branding.headerText}</p>
            )}
            {branding.clinicAddress && (
              <p className="text-xs text-slate-600">{branding.clinicAddress}</p>
            )}
            <p className="text-xs text-slate-600">
              {[branding.clinicPhone, branding.clinicEmail].filter(Boolean).join(" · ")}
            </p>
            {branding.clinicRegistrationDetails && (
              <p className="text-[11px] text-slate-500">
                {branding.clinicRegistrationDetails}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              {tLabel(dict, "prescription.title", "PRESCRIPTION")}
            </p>
            <h1 className="mt-0.5 text-lg font-bold text-slate-900">{doctorName}</h1>
            {doctorQualifications && (
              <p className="text-xs text-slate-700">{doctorQualifications}</p>
            )}
            {doctorRegNo && (
              <p className="text-xs text-slate-500">
                {tLabel(dict, "doctor.reg_no", "Reg. No.")}: {doctorRegNo}
              </p>
            )}
          </div>
        </header>

        {/* 4–7. Patient & Visit Metadata */}
        <section className="rx-print-section mt-4 grid gap-2 border-b border-slate-200 pb-3 text-sm sm:grid-cols-2">
          <div className="space-y-0.5">
            <p>
              <strong>{tLabel(dict, "patient.label", "Patient")}:</strong>{" "}
              {displayPatientName}
            </p>
            {displayPatientId && (
              <p className="text-xs text-slate-600">
                <strong>{tLabel(dict, "patient.id", "Patient ID")}:</strong>{" "}
                {displayPatientId}
              </p>
            )}
            {(displayAge !== null || displayGender) && (
              <p className="text-xs text-slate-600">
                <strong>{tLabel(dict, "patient.age_gender", "Age / Gender")}:</strong>{" "}
                {[displayAge !== null ? `${displayAge} yrs` : null, displayGender]
                  .filter(Boolean)
                  .join(" / ")}
              </p>
            )}
          </div>
          <div className="space-y-0.5 text-left sm:text-right">
            <p>
              <strong>{tLabel(dict, "prescription.date", "Date")}:</strong>{" "}
              {new Date(prescription.prescriptionDate).toLocaleDateString(langMeta.locale)}
            </p>
            {branding.printConfig.showTokenNumber && displayToken !== null && (
              <p className="text-xs text-slate-600">
                <strong>{tLabel(dict, "prescription.token", "Token No.")}:</strong>{" "}
                #{displayToken}
              </p>
            )}
            <p className="text-[11px] uppercase text-slate-500">
              {prescription.status} · {prescription.fulfillmentType}
            </p>
          </div>
        </section>

        {/* 8. Vitals & 9. Diagnosis */}
        {(branding.printConfig.showVitals && displayVitals) ||
        (branding.printConfig.showDiagnosis && displayDiagnosis) ? (
          <section className="rx-print-section mt-3 grid gap-2 border-b border-slate-100 pb-3 text-sm sm:grid-cols-2">
            {branding.printConfig.showVitals && displayVitals && (
              <p>
                <strong>{tLabel(dict, "notes.vitals", "Vitals")}:</strong>{" "}
                {displayVitals}
              </p>
            )}
            {branding.printConfig.showDiagnosis && displayDiagnosis && (
              <p>
                <strong>{tLabel(dict, "diagnosis.heading", "Diagnosis")}:</strong>{" "}
                {displayDiagnosis}
              </p>
            )}
          </section>
        ) : null}

        {/* 10–15. Medicine List Table */}
        <section className="mt-4">
          <h2 className="text-sm font-bold text-slate-900">
            {tLabel(dict, "medicine.heading", "Rx Medicines")}
          </h2>
          <table className="mt-2 min-w-full divide-y divide-slate-300 border border-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-700">
              <tr>
                <th className="w-8 px-2.5 py-2">#</th>
                <th className="px-2.5 py-2">
                  {tLabel(dict, "medicine.name_col", "Medicine")}
                </th>
                <th className="px-2.5 py-2">
                  {tLabel(dict, "dosage.col", "Dose / Frequency")}
                </th>
                <th className="px-2.5 py-2">
                  {tLabel(dict, "duration.col", "Duration / Qty")}
                </th>
                <th className="px-2.5 py-2">
                  {tLabel(dict, "meal.col", "Meal Timing")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {prescription.items.map((item, idx) => {
                const mealKey = mealTimingToTranslationKey(item.mealTiming);
                const mealLabel = mealKey
                  ? tLabel(dict, mealKey, item.mealTiming.replace(/_/g, " "))
                  : item.mealTiming.replace(/_/g, " ");
                return (
                  <tr key={item.id} className="rx-print-row align-top">
                    <td className="px-2.5 py-2 text-slate-500">{idx + 1}</td>
                    <td className="px-2.5 py-2 break-words">
                      <p className="font-semibold text-slate-900">
                        {item.medicineNameSnapshot}
                        {item.strengthSnapshot ? ` ${item.strengthSnapshot}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.dosageFormSnapshot}
                      </p>
                      {item.specialInstructions && (
                        <p className="mt-0.5 text-xs italic text-slate-700">
                          {item.specialInstructions}
                        </p>
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-slate-800 break-words">
                      {item.dose} · {item.frequency}
                    </td>
                    <td className="px-2.5 py-2 text-slate-800">
                      {item.duration} (Qty: {item.quantity})
                    </td>
                    <td className="px-2.5 py-2 text-xs text-slate-700">
                      {mealLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* 16. General Instructions & Follow-up */}
        {(displayInstructions || displayFollowUp) && (
          <section className="rx-print-section mt-4 space-y-2 border-t border-slate-200 pt-3 text-sm">
            {displayInstructions && (
              <div>
                <h3 className="font-semibold text-slate-900">
                  {tLabel(dict, "notes.general_instructions", "General Instructions")}
                </h3>
                <p className="mt-0.5 whitespace-pre-wrap text-slate-700">
                  {displayInstructions}
                </p>
              </div>
            )}
            {displayFollowUp && (
              <p className="text-slate-800">
                <strong>{tLabel(dict, "followup.heading", "Follow-up Date")}:</strong>{" "}
                {displayFollowUp}
              </p>
            )}
          </section>
        )}

        {/* 17. Doctor Signature Area */}
        {branding.printConfig.showDoctorSignature && (
          <div className="rx-print-section mt-10 flex justify-end">
            <div className="w-56 border-t border-slate-400 pt-1.5 text-center text-xs text-slate-700">
              <p className="font-semibold">{doctorName}</p>
              <p className="text-slate-500">
                {tLabel(dict, "signature.label", "Doctor's Signature")}
              </p>
            </div>
          </div>
        )}

        {/* 18. Clinic Footer */}
        {branding.printConfig.showFooter && branding.footerText && (
          <footer className="rx-print-section mt-8 border-t border-slate-200 pt-2 text-center text-[11px] text-slate-500">
            {branding.footerText}
          </footer>
        )}
      </article>
    </div>
  );
}
