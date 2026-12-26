"use client";

import { useState } from "react";
import { Download, FileJson } from "lucide-react";

export function DiagnosticsClient() {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function downloadReport() {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch("/api/system/diagnostics", { cache: "no-store" });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error?.message ?? "Could not export diagnostic report.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "clinic-diagnostic-report.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error while exporting diagnostic report.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">DIAGNOSTICS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Diagnostic Report Export</h1>
        <p className="mt-1 text-sm text-slate-500">
          Exports a sanitized JSON report containing versions, migration count, health status, and
          redacted recent log entries. Never includes credentials, tokens, or patient records.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-3 text-slate-800">
          <FileJson size={20} className="text-teal-700" />
          <div>
            <p className="text-sm font-semibold">Sanitized Support Bundle (JSON)</p>
            <p className="text-xs text-slate-500">
              Safe to share with technical support without exposing private clinic data.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void downloadReport()}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          <Download size={16} />
          {downloading ? "Generating…" : "Download Diagnostic Report"}
        </button>
      </section>
    </div>
  );
}
