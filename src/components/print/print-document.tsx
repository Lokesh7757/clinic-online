import React from "react";
import { Printer, X } from "lucide-react";

export const A4_PAGE_STANDARD = {
  widthMm: 210,
  heightMm: 297,
  portraitMargin: "12mm 14mm",
  landscapeMargin: "10mm 12mm",
} as const;

export const SUPPORTED_PRINT_LANGUAGES = ["en", "hi", "mr", "kn"] as const;
export type PrintLanguage = (typeof SUPPORTED_PRINT_LANGUAGES)[number];

export interface PrintClinicInfo {
  clinicName: string;
  doctorName?: string;
  doctorQualifications?: string;
  registrationNo?: string;
  address?: string;
  phone?: string;
  logoUrl?: string;
}

export function getPrintLangClass(lang?: string | null): string {
  if (lang === "kn") return "lang-kn";
  if (lang === "hi") return "lang-hi";
  if (lang === "mr") return "lang-mr";
  return "";
}

export function PrintPreviewToolbar({
  title,
  onPrint,
  onClose,
}: {
  title: string;
  onPrint?: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrint ?? (() => window.print())}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
        >
          <Printer size={15} aria-hidden="true" />
          Print A4
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <X size={15} aria-hidden="true" />
            Close
          </button>
        )}
      </div>
    </div>
  );
}

export function PrintDocumentHeader({
  clinic,
  documentTitle,
  reference,
  dateLabel,
  language = "en",
}: {
  clinic: PrintClinicInfo;
  documentTitle: string;
  reference?: string;
  dateLabel?: string;
  language?: PrintLanguage;
}) {
  return (
    <header className={`print-avoid-break mb-4 border-b-2 border-slate-800 pb-3 ${getPrintLangClass(language)}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {clinic.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinic.logoUrl} alt={`${clinic.clinicName} logo`} className="h-12 w-12 object-contain" />
          )}
          <div>
            <h1 className="text-lg font-bold text-slate-900">{clinic.clinicName}</h1>
            {clinic.address && <p className="text-xs text-slate-600">{clinic.address}</p>}
            {clinic.phone && <p className="text-xs text-slate-600">Phone: {clinic.phone}</p>}
          </div>
        </div>
        <div className="text-right text-xs text-slate-700">
          {clinic.doctorName && <p className="text-sm font-semibold text-slate-900">{clinic.doctorName}</p>}
          {clinic.doctorQualifications && <p>{clinic.doctorQualifications}</p>}
          {clinic.registrationNo && <p>Reg. No.: {clinic.registrationNo}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-slate-900">{documentTitle}</span>
        <div className="flex items-center gap-4 text-slate-600">
          {reference && <span>Ref: {reference}</span>}
          {dateLabel && <span>Date: {dateLabel}</span>}
        </div>
      </div>
    </header>
  );
}

export function PrintDocumentFooter({
  note,
  showSignature = false,
  doctorName,
}: {
  note?: string;
  showSignature?: boolean;
  doctorName?: string;
}) {
  return (
    <footer className="print-avoid-break mt-6 border-t border-slate-300 pt-3 text-xs text-slate-600">
      <div className="flex items-end justify-between gap-4">
        <p className="max-w-md">{note ?? ""}</p>
        {showSignature && (
          <div className="min-w-[160px] text-center">
            <div className="mb-1 h-10 border-b border-slate-400" />
            <p className="font-medium text-slate-800">{doctorName ?? "Authorized Signature"}</p>
          </div>
        )}
      </div>
    </footer>
  );
}
