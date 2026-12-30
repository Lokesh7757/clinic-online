"use client";

import { useEffect, useState } from "react";
import { RefreshCw, ShieldAlert, CheckCircle2, AlertTriangle } from "lucide-react";

interface HealthComponent {
  status: "healthy" | "degraded" | "unavailable";
  checkedAtUtc: string;
  details: Record<string, string | number | boolean | null>;
}

interface SystemStatusPayload {
  appVersion: string;
  expectedSchemaVersion: string;
  migrationCount: number;
  pendingMigrationsCount: number;
  lanModeEnabled: boolean;
  paths: Record<string, string>;
  sqlServerVerification: string;
  backupSummary: {
    totalMetadataFiles: number;
    verifiedBackupsCount: number;
    lastSuccessfulBackupId: string | null;
    lastSuccessfulBackupAtUtc: string | null;
  };
  licensingSummary: {
    configured: boolean;
    offlineGraceDays: number;
    expiryMode: string;
    patientDataShared: boolean;
  };
  health: {
    status: "healthy" | "degraded" | "unavailable";
    components: {
      database: HealthComponent;
      storage: HealthComponent;
      licensing: HealthComponent;
    };
  };
}

function StatusBadge({ status }: { status: "healthy" | "degraded" | "unavailable" }) {
  if (status === "healthy") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 size={13} /> Healthy
      </span>
    );
  }
  if (status === "degraded") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        <AlertTriangle size={13} /> Degraded
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
      <ShieldAlert size={13} /> Unavailable
    </span>
  );
}

export function SystemStatusClient() {
  const [data, setData] = useState<SystemStatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/system/status", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to load system status.");
        setData(null);
      } else {
        setData(json as SystemStatusPayload);
      }
    } catch {
      setError("Network error while checking local system status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-teal-700">OPERATIONS</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">System &amp; Database Status</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live local readiness checks without exposing database credentials or sensitive paths.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Checking local services…
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Overall Health</p>
              <div className="mt-2">
                <StatusBadge status={data.health.status} />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">App Version</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">v{data.appVersion}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Expected Schema</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {data.expectedSchemaVersion}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Pending Migrations</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {data.pendingMigrationsCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Last Verified Backup</p>
              <p className="mt-2 text-xs font-semibold text-slate-900">
                {data.backupSummary?.lastSuccessfulBackupId ?? "None yet"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Network Mode</p>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                {data.lanModeEnabled ? "LAN Enabled" : "Localhost Only"}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {(["database", "storage", "licensing"] as const).map((key) => {
              const comp = data.health.components[key];
              return (
                <section key={key} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold capitalize text-slate-900">{key}</h2>
                    <StatusBadge status={comp.status} />
                  </div>
                  <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
                    {Object.entries(comp.details).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <dt className="text-slate-500">{k}</dt>
                        <dd className="text-right font-medium text-slate-800">{String(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
