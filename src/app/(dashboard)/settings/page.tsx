import type { Metadata } from "next";
import Link from "next/link";
import { SettingsClient } from "@/modules/settings/components/settings-client";

export const metadata: Metadata = {
  title: "Settings",
};

const suiteAdminLinks = [
  { href: "/settings/system", title: "System & Database Status", desc: "Check local health, schema version, and network mode." },
  { href: "/settings/backups", title: "Backup & Recovery", desc: "Configure daily SQL Server backup policy and view history." },
  { href: "/settings/diagnostics", title: "Diagnostic Report", desc: "Export sanitized JSON diagnostics with zero patient data." },
  { href: "/settings/updates", title: "Application Updates", desc: "View version, schema compatibility, and rollback guide." },
  { href: "/settings/languages", title: "Languages", desc: "Enable English, Hindi, Marathi, or Kannada prescriptions." },
  { href: "/settings/translations", title: "Translations", desc: "Manage clinic-specific prescription labels and phrases." },
  { href: "/settings/prescription", title: "Print Branding", desc: "Customize A4 prescription header, footer, and signature." },
  { href: "/license", title: "License & Subscription", desc: "Inspect Ed25519 licensing boundary and device identifier." },
];

export default function SettingsPage() {
  return (
    <div className="space-y-8">
      <SettingsClient />
      <section className="mx-auto max-w-6xl space-y-4 border-t border-slate-200 pt-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Suite Operations &amp; Localization</h2>
          <p className="text-sm text-slate-500">
            Additional local deployment, backup, localization, and licensing tools.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {suiteAdminLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
            >
              <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
