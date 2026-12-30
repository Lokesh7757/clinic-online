import type { Metadata } from "next";

export const metadata: Metadata = { title: "Audit History" };

export default function AuditPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <p className="text-sm font-medium text-teal-700">SECURITY &amp; COMPLIANCE</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Audit History</h1>
        <p className="mt-1 text-sm text-slate-500">
          Append-only, server-generated audit records stored in{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">dbo.AuditLogs</code> and
          exposed via{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">GET /api/audit</code>.
        </p>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Passwords, tokens, activation secrets, and clinical note bodies are excluded from audit
        descriptions.
      </section>
    </div>
  );
}
