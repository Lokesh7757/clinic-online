"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";

interface UpdateStatusPayload {
  currentAppVersion: string;
  expectedSchemaVersion: string;
  autoUpdateEnabled: boolean;
  updateChannel: string;
  signatureVerificationImplemented: boolean;
  rollbackProcedureDoc: string;
  notes: string;
}

export function UpdatesClient() {
  const [data, setData] = useState<UpdateStatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/system/updates", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) setError(json?.error?.message ?? "Unable to load update status.");
        else setData(json as UpdateStatusPayload);
      } catch {
        setError("Network error while checking update status.");
      }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">MAINTENANCE</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Application Updates</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manual verified installer workflow with mandatory pre-update backup and rollback guide.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {data && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-xs uppercase text-slate-500">Current Version</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">v{data.currentAppVersion}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Schema Version</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {data.expectedSchemaVersion}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Update Channel</p>
              <p className="mt-1 font-medium text-slate-800">{data.updateChannel}</p>
            </div>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldAlert size={16} /> Automatic Updates Disabled by Policy
            </p>
            <p className="mt-1 text-xs">{data.notes}</p>
            <p className="mt-2 text-xs">
              Rollback procedure:{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5">{data.rollbackProcedureDoc}</code>
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
