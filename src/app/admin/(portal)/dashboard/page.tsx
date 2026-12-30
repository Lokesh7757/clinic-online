"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Building2, CheckCircle2, Clock, ShieldOff } from "lucide-react";

interface DashboardPayload {
  counts: {
    totalClinics: number;
    activeSubscriptions: number;
    expiringSoon: number;
    expiredSubscriptions: number;
    suspendedClinics: number;
    scheduledSubscriptions: number;
  };
  expiringClinics: Array<{
    clinicId: string;
    clinicName: string;
    planName: string;
    endDate: string;
    remainingDays: number;
  }>;
  recentClinics: Array<{
    clinicId: string;
    clinicName: string;
    doctorName: string;
    registeredEmail: string;
    status: string;
    createdAt: string;
  }>;
  recentAudits: Array<{
    auditId: string;
    action: string;
    entityType: string;
    reference: string | null;
    adminName: string | null;
    createdAt: string;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/dashboard", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as DashboardPayload & {
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok) {
          setError(json?.error?.message ?? "Could not load dashboard metrics.");
          return;
        }
        setData(json);
      })
      .catch(() => {
        if (active) setError("Could not reach the licensing API.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-slate-500">Loading licensing overview...</p>;
  }

  const cards = [
    { label: "Total Clinics", value: data.counts.totalClinics, icon: Building2, tone: "text-slate-900" },
    { label: "Active", value: data.counts.activeSubscriptions, icon: CheckCircle2, tone: "text-emerald-700" },
    { label: "Expiring (7 days)", value: data.counts.expiringSoon, icon: AlertTriangle, tone: "text-amber-600" },
    { label: "Expired", value: data.counts.expiredSubscriptions, icon: Clock, tone: "text-rose-700" },
    { label: "Suspended", value: data.counts.suspendedClinics, icon: ShieldOff, tone: "text-slate-700" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Licensing Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Subscription overview across all registered Clinic Desk accounts.
          </p>
        </div>
        <Link
          href="/admin/clinics"
          className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Manage Clinics
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="mb-2 flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">{card.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <p className={`text-2xl font-bold ${card.tone}`}>{card.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Expiring Within 7 Days</h2>
          {data.expiringClinics.length === 0 ? (
            <p className="text-sm text-slate-500">No subscriptions expiring in the next 7 days.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.expiringClinics.map((item) => (
                <Link
                  key={item.clinicId}
                  href={`/admin/clinics/${item.clinicId}`}
                  className="flex items-center justify-between py-3 transition hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.clinicName}</p>
                    <p className="text-xs text-slate-500">
                      {item.planName} • Expires {item.endDate.slice(0, 10)}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    {item.remainingDays}d left
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Recent Clinics</h2>
          {data.recentClinics.length === 0 ? (
            <p className="text-sm text-slate-500">No clinics registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentClinics.map((clinic) => (
                <Link
                  key={clinic.clinicId}
                  href={`/admin/clinics/${clinic.clinicId}`}
                  className="flex items-center justify-between py-3 transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {clinic.clinicName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {clinic.doctorName} • {clinic.registeredEmail}
                    </p>
                  </div>
                  <span className="ml-3 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {clinic.status}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Recent Admin Activity</h2>
          <Link href="/admin/audit-logs" className="text-xs font-medium text-teal-700 hover:underline">
            View all
          </Link>
        </div>
        {data.recentAudits.length === 0 ? (
          <p className="text-sm text-slate-500">No recent audit events.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-sm">
            {data.recentAudits.map((log) => (
              <div key={log.auditId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-medium text-slate-900">{log.action}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    {log.entityType}
                    {log.reference ? ` • ${log.reference}` : ""}
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
