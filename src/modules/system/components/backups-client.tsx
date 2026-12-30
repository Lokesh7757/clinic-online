"use client";

import { useEffect, useState } from "react";
import { DatabaseBackup, ShieldCheck, AlertTriangle } from "lucide-react";

interface BackupItem {
  backupId: string;
  createdAtUtc: string;
  backupType: string;
  databaseName: string;
  schemaVersion: string;
  encrypted: boolean;
  verifiedWithRestoreVerifyOnly: boolean;
  sizeBytes: number;
}

interface BackupConfig {
  backupDirectory: string;
  dailyBackupTime: string;
  retentionDays: number;
  maxBackupsToRetain: number;
  includeAttachments: boolean;
  includeConfigSanitized: boolean;
  encrypted: boolean;
}

export function BackupsClient() {
  const [config, setConfig] = useState<BackupConfig | null>(null);
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setError(null);
    try {
      const res = await fetch("/api/system/backups", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to load backup settings.");
        return;
      }
      setConfig(json.config as BackupConfig);
      setBackups((json.backups ?? []) as BackupItem[]);
    } catch {
      setError("Network error while loading backup information.");
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function handleValidate(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/system/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: {
            ...config,
            backupDirectory: "C:\\ProgramData\\ClinicManagement\\backups",
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Validation failed.");
      } else {
        setMessage(json.message);
      }
    } catch {
      setError("Network error while validating backup configuration.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">DATA PROTECTION</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Backup &amp; Recovery</h1>
        <p className="mt-1 text-sm text-slate-500">
          SQL Server FULL backups with CHECKSUM, RESTORE VERIFYONLY, and attachment archiving.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle size={16} /> Live SQL Server Backup Pending Host Setup
        </p>
        <p className="mt-1">
          SQL Server Express is not installed in this environment. Use{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
            deploy/windows/backup-daily.ps1
          </code>{" "}
          and{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
            deploy/windows/restore-clinic.ps1
          </code>{" "}
          on the target Windows clinic host.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {config && (
        <form onSubmit={handleValidate} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <DatabaseBackup size={16} /> Backup Policy Configuration
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm text-slate-700">
              Daily Backup Time (UTC HH:mm)
              <input
                type="text"
                value={config.dailyBackupTime}
                onChange={(e) => setConfig({ ...config, dailyBackupTime: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm text-slate-700">
              Retention Days
              <input
                type="number"
                min={7}
                max={3650}
                value={config.retentionDays}
                onChange={(e) => setConfig({ ...config, retentionDays: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm text-slate-700">
              Max Backups to Retain
              <input
                type="number"
                min={3}
                max={365}
                value={config.maxBackupsToRetain}
                onChange={(e) =>
                  setConfig({ ...config, maxBackupsToRetain: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {saving ? "Validating…" : "Validate Policy & Queue Host Script"}
          </button>
        </form>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck size={16} /> Verified Backup History
        </h2>
        {backups.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No backup metadata files found yet in the local backups directory.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Backup ID</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Schema</th>
                  <th className="py-2 pr-4">Verified</th>
                  <th className="py-2">Encrypted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.backupId}>
                    <td className="py-2 pr-4 font-mono text-xs">{b.backupId}</td>
                    <td className="py-2 pr-4">{b.backupType}</td>
                    <td className="py-2 pr-4">{b.schemaVersion}</td>
                    <td className="py-2 pr-4">{b.verifiedWithRestoreVerifyOnly ? "Yes" : "No"}</td>
                    <td className="py-2">{b.encrypted ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
