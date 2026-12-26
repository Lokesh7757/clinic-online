import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Settings" };

const adminLinks = [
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
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-sm font-medium text-teal-700">PREFERENCES &amp; OPERATIONS</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Account password updates use{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">POST /api/auth/change-password</code>.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {adminLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
          >
            <h2 className="text-sm font-semibold text-slate-900">{item.title}</h2>
            <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
          </Link>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Clinic Admin patient access policy:{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">CLINIC_ADMIN_PATIENT_ACCESS</code>{" "}
            (default: <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">full</code> within clinic).
          </li>
          <li>
            PDF uploads toggle:{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">UPLOAD_ALLOW_PDF</code>{" "}
            (default: disabled).
          </li>
          <li>
            License expiry mode:{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">LICENSE_EXPIRY_MODE</code>{" "}
            (default: <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">read_only</code>).
          </li>
        </ul>
      </section>
    </div>
  );
}
