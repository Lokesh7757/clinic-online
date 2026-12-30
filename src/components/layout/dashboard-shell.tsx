import Link from "next/link";
import { Activity, ClipboardList, FileText, LayoutDashboard, LogOut, Pill, Receipt, Settings, Stethoscope, Users, Warehouse, BarChart3 } from "lucide-react";
import { signOut } from "@/auth";
import { canViewNavItem, type PermissionCode, type RoleCode } from "@/lib/rbac";

const navigation = [
  ["Dashboard", "/dashboard", LayoutDashboard], ["Patients", "/patients", Users], ["OPD & Tokens", "/opd", ClipboardList],
  ["Consultation", "/consultation", Stethoscope], ["Prescriptions", "/prescriptions", FileText], ["Masters", "/masters", Activity],
  ["Medicine Inventory", "/inventory", Warehouse], ["Dispensing", "/dispensing", Pill], ["Billing", "/billing", Receipt], ["Reports", "/reports", BarChart3], ["Settings", "/settings", Settings],
] as const;

export function DashboardShell({
  children,
  name,
  roles,
  permissions,
  active = true,
}: {
  children: React.ReactNode;
  name: string;
  roles?: RoleCode[];
  permissions?: PermissionCode[];
  active?: boolean;
}) {
  // UX-only navigation filtering; real security is enforced server-side in API routes and server actions.
  const visibleNavigation =
    roles && permissions
      ? navigation.filter(([, href]) => canViewNavItem({ active, roles, permissions }, href))
      : navigation;

  return (
    <div className="min-h-screen md:flex print:block">
      <aside className="border-b border-slate-200 bg-white md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-r md:border-b-0 print:hidden">
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-teal-700 text-white">
              <Stethoscope size={19} aria-hidden="true" />
            </span>
            <span className="font-semibold text-slate-900">Clinic Desk</span>
          </div>
          <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }} className="md:hidden">
            <button aria-label="Sign out" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </form>
        </div>
        <nav aria-label="Main navigation" className="grid grid-cols-2 gap-1 p-3 sm:grid-cols-3 md:block md:flex-1 md:space-y-1 md:overflow-y-auto">
          {visibleNavigation.map(([label, href, Icon]) => (
            <Link key={href} href={href} className="flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-teal-50 hover:text-teal-800">
              <Icon size={17} aria-hidden="true" />
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </nav>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }} className="hidden border-t border-slate-100 p-3 md:block">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-600 transition-colors hover:bg-slate-100">
            <LogOut size={17} aria-hidden="true" /> Sign out
          </button>
        </form>
      </aside>
      <div className="min-w-0 flex-1 md:ml-64 print:ml-0">
        <header data-app-header="true" className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 print:hidden">
          <p className="truncate text-sm text-slate-500">
            Clinic Management / <span className="font-medium text-slate-800">OPD</span>
          </p>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <span className="truncate max-w-[160px] sm:max-w-none">{name}</span>
          </div>
        </header>
        <main className="p-4 sm:p-6 md:p-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
