import Link from "next/link";
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  Factory,
  FileClock,
  FileText,
  KeyRound,
  Languages,
  LayoutDashboard,
  LogOut,
  Package,
  Pill,
  Printer,
  Receipt,
  Settings,
  Stethoscope,
  Syringe,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { signOut } from "@/auth";

const primaryNav = [
  ["Dashboard", "/dashboard", LayoutDashboard],
  ["OPD & Queue", "/opd", ClipboardList],
  ["IPD", "/ipd", Building2],
  ["Patients", "/patients", Users],
  ["Add Patient", "/patients/new", UserPlus],
  ["Rx Templates", "/prescription-templates", FileText],
  ["Dispensing", "/dispensing", Syringe],
  ["Billing", "/billing", Receipt],
  ["Reports", "/reports", BarChart3],
] as const;

const masterNav = [
  ["Companies", "/companies", Factory],
  ["Medicines", "/medicines", Pill],
  ["Diseases", "/diseases", Activity],
  ["Symptoms", "/symptoms", Stethoscope],
  ["Inventory", "/inventory", Package],
] as const;

const adminNav = [
  ["Clinic Profile", "/clinic", Building2],
  ["Languages", "/settings/languages", Languages],
  ["Translations", "/settings/translations", Languages],
  ["Print Branding", "/settings/prescription", Printer],
  ["Users", "/users", UsersRound],
  ["License", "/license", KeyRound],
  ["Audit History", "/audit", FileClock],
  ["Settings", "/settings", Settings],
  ["System Status", "/settings/system", Activity],
  ["Backups", "/settings/backups", FileText],
] as const;

export function DashboardShell({
  children,
  name,
  role,
}: {
  children: React.ReactNode;
  name: string;
  role?: string;
}) {
  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="border-b border-slate-200 bg-white print:hidden md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-r md:border-b-0">
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
          <span className="grid size-9 place-items-center rounded-xl bg-teal-700 text-white">
            <Stethoscope size={19} />
          </span>
          <div>
            <span className="block text-sm font-semibold leading-tight text-slate-900">
              Clinic Desk
            </span>
            <span className="block text-xs text-slate-500">Local Clinic Suite</span>
          </div>
        </div>
        <nav
          aria-label="Main navigation"
          className="grid grid-cols-2 gap-1 p-3 md:block md:flex-1 md:space-y-4 md:overflow-y-auto"
        >
          <div className="space-y-0.5">
            {primaryNav.map(([label, href, Icon]) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-teal-50 hover:text-teal-800"
              >
                <Icon size={16} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
          <div className="space-y-0.5 border-t border-slate-100 pt-2">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Masters &amp; Stock
            </p>
            {masterNav.map(([label, href, Icon]) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-teal-50 hover:text-teal-800"
              >
                <Icon size={16} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
          <div className="col-span-2 space-y-0.5 border-t border-slate-100 pt-2">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Admin &amp; Print
            </p>
            {adminNav.map(([label, href, Icon]) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-teal-50 hover:text-teal-800"
              >
                <Icon size={16} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
          className="hidden border-t border-slate-100 p-3 md:block"
        >
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-100"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </form>
      </aside>
      <div className="min-w-0 flex-1 md:ml-64 print:ml-0">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 print:hidden">
          <p className="text-sm text-slate-500">
            Clinic Management / <span className="text-slate-800">Local Workspace</span>
          </p>
          <div className="flex items-center gap-3">
            {role && (
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                {role.replace("_", " ")}
              </span>
            )}
            <span className="text-sm font-medium text-slate-900">{name}</span>
          </div>
        </header>
        <main className="p-5 md:p-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
