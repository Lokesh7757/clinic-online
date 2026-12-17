import Link from "next/link";
import { Activity, ClipboardList, FileText, LayoutDashboard, LogOut, Receipt, Settings, Stethoscope, Users, Warehouse, BarChart3 } from "lucide-react";
import { signOut } from "@/auth";

const navigation = [
  ["Dashboard", "/dashboard", LayoutDashboard], ["Patients", "/patients", Users], ["OPD & Tokens", "/opd", ClipboardList],
  ["Consultation", "/consultation", Stethoscope], ["Prescriptions", "/prescriptions", FileText], ["Masters", "/masters", Activity],
  ["Medicine Inventory", "/inventory", Warehouse], ["Billing", "/billing", Receipt], ["Reports", "/reports", BarChart3], ["Settings", "/settings", Settings],
] as const;

export function DashboardShell({ children, name }: { children: React.ReactNode; name: string }) {
  return <div className="min-h-screen md:flex">
    <aside className="border-b border-slate-200 bg-white md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-r md:border-b-0">
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5"><span className="grid size-9 place-items-center rounded-xl bg-teal-700 text-white"><Stethoscope size={19}/></span><span className="font-semibold">Clinic Desk</span></div>
      <nav aria-label="Main navigation" className="grid grid-cols-2 gap-1 p-3 md:block md:flex-1 md:space-y-1 md:overflow-y-auto">
        {navigation.map(([label, href, Icon]) => <Link key={href} href={href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-600 hover:bg-teal-50 hover:text-teal-800"><Icon size={17}/>{label}</Link>)}
      </nav>
      <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }} className="hidden border-t border-slate-100 p-3 md:block"><button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-100"><LogOut size={17}/>Sign out</button></form>
    </aside>
    <div className="min-w-0 flex-1 md:ml-64"><header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6"><p className="text-sm text-slate-500">Clinic Management / <span className="text-slate-800">OPD</span></p><div className="text-sm font-medium">{name}</div></header><main className="p-5 md:p-8">{children}</main></div>
  </div>;
}
