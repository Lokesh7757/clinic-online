import Link from "next/link";
import { OnboardingForm } from "@/modules/onboarding/components/onboarding-form";

export default function RegisterPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold text-teal-700">CLINIC ONBOARDING</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Register your clinic</h1>
        <p className="mt-1 text-sm text-slate-500">
          Submit your clinic application for administrator approval. Approval and license activation
          are separate steps.
        </p>
        <OnboardingForm />
        <p className="mt-6 text-center text-sm text-slate-500">
          Already registered?{" "}
          <Link href="/login" className="font-medium text-teal-700 hover:underline">
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
