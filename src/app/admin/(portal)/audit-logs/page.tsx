"use client";

import { useEffect, useState } from "react";

interface AuditLogRow {
  auditId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  reference: string | null;
  adminName: string | null;
  adminEmail: string | null;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/audit-logs", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          logs?: AuditLogRow[];
          error?: { message?: string };
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Failed to load audit logs.");
          setLoading(false);
          return;
        }
        setLogs(json?.logs ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Could not reach the licensing API.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Admin Audit Logs</h1>
        <p className="text-sm text-slate-500">
          Security and licensing actions recorded in the central database.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.auditId} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{log.action}</td>
                  <td className="px-4 py-3 text-slate-700">{log.entityType}</td>
                  <td className="px-4 py-3 text-slate-600">{log.reference ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {log.adminName || log.adminEmail || "System"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
