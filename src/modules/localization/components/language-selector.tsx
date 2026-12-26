"use client";

import {
  LANGUAGE_CONFIG,
  SUPPORTED_LANGUAGE_CODES,
} from "@/modules/localization/config/languages";
import type { SupportedLanguageCode } from "@/modules/localization/types";

export function PrescriptionLanguageSelector({
  value,
  onChange,
  enabledCodes = SUPPORTED_LANGUAGE_CODES,
  disabled = false,
}: {
  value: SupportedLanguageCode;
  onChange: (code: SupportedLanguageCode) => void;
  enabledCodes?: readonly SupportedLanguageCode[];
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
      <span>Prescription Language</span>
      <select
        aria-label="Prescription Language"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as SupportedLanguageCode)}
        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100"
      >
        {SUPPORTED_LANGUAGE_CODES.map((code) => {
          const meta = LANGUAGE_CONFIG[code];
          const isEnabled = code === "en" || enabledCodes.includes(code);
          if (!isEnabled) return null;
          return (
            <option key={code} value={code}>
              {meta.code === "en"
                ? meta.englishName
                : `${meta.nativeName} (${meta.englishName})`}
            </option>
          );
        })}
      </select>
    </label>
  );
}
