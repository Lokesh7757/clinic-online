"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";

export default function ActivateLicensePage() {
  const router = useRouter();
  const [activationKey, setActivationKey] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activatedInfo, setActivatedInfo] = useState<{
    clinicName: string;
    planName: string;
    expiryDate: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/local-license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activationKey, email, password }),
      });

      const data = (await response.json().catch(() => null)) as {
        activated?: boolean;
        clinicName?: string;
        planName?: string;
        expiryDate?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !data?.activated) {
        setError(data?.error?.message ?? "Activation failed. Please verify your license key and credentials.");
        return;
      }

      setActivatedInfo({
        clinicName: data.clinicName ?? "Your Clinic",
        planName: data.planName ?? "Active Plan",
        expiryDate: data.expiryDate ?? "",
      });

      setTimeout(() => {
        router.push("/login");
      }, 1500);
    } catch {
      setError("Could not connect to the licensing server. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Activate Clinic Desk
            </h1>
            <p className="text-xs text-slate-500">License &amp; Device Verification</p>
          </div>
        </div>

        {activatedInfo ? (
          <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <span>License Activated</span>
            </div>
            <p>
              <strong>{activatedInfo.clinicName}</strong> is now activated on{" "}
              <strong>{activatedInfo.planName}</strong>
              {activatedInfo.expiryDate ? ` until ${activatedInfo.expiryDate.slice(0, 10)}` : ""}.
            </p>
            <p className="text-xs text-emerald-700">Redirecting to doctor sign in...</p>
            <Link
              href="/login"
              className="inline-block rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Continue to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-slate-600">
              Enter the activation key and doctor credentials provided by your Clinic Desk
              administrator to activate this computer.
            </p>

            {error ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >
                {error}
              </div>
            ) : null}

            <div>
              <label htmlFor="activation-key" className="mb-1.5 block text-sm font-medium text-slate-700">
                Activation Key
              </label>
              <input
                id="activation-key"
                type="text"
                required
                value={activationKey}
                onChange={(e) => setActivationKey(e.target.value)}
                placeholder="CLINIC-XXXX-XXXX-XXXX-XXXX"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div>
              <label htmlFor="doctor-email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Registered Email
              </label>
              <input
                id="doctor-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="doctor@clinic.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <div>
              <label htmlFor="doctor-password" className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="doctor-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              {loading ? "Activating..." : "Activate Device"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          Your patient records stay stored locally on this computer and are never uploaded.
        </p>
      </div>
    </main>
  );
}
