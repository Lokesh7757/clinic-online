import Link from "next/link";
import { LoginForm } from "@/modules/auth/components/login-form";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <section className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold text-teal-700">CLINIC MANAGEMENT</p>
        <h1 className="mt-3 text-2xl font-semibold text-slate-900">Sign in</h1>
        <p className="mt-2 text-sm text-slate-500">
          Use your approved clinic doctor account to continue.
        </p>
        <LoginForm />
        <p className="mt-6 text-center text-sm text-slate-500">
          New clinic?{" "}
          <Link href="/register" className="font-medium text-teal-700 hover:underline">
            Register your clinic
          </Link>
        </p>
      </section>
    </main>
  );
}
