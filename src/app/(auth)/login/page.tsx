import { LoginForm } from "@/modules/auth/components/login-form";

export default function LoginPage() {
  return <main className="grid min-h-screen place-items-center px-4">
    <section className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <p className="text-sm font-semibold text-teal-700">CLINIC MANAGEMENT</p>
      <h1 className="mt-3 text-2xl font-semibold">Sign in</h1>
      <p className="mt-2 text-sm text-slate-500">Use your clinic doctor account to continue.</p>
      <LoginForm />
    </section>
  </main>;
}
