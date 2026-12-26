"use client";

import Link from "next/link";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { clinicOnboardingSchema } from "@/lib/validation/phase1";

type FormValues = z.input<typeof clinicOnboardingSchema>;

export function OnboardingForm() {
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(clinicOnboardingSchema),
  });

  async function onSubmit(values: FormValues) {
    setServerError(null);
    const res = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = (await res.json()) as {
      clinic?: { clinicCode: string };
      error?: { message?: string };
    };
    if (!res.ok) {
      setServerError(data.error?.message ?? "Registration could not be submitted.");
      return;
    }
    setSubmittedCode(data.clinic?.clinicCode ?? "PENDING");
  }

  if (submittedCode) {
    return (
      <div className="mt-6 rounded-xl border border-teal-200 bg-teal-50 p-6 text-teal-900">
        <h2 className="text-lg font-semibold">Application submitted</h2>
        <p className="mt-2 text-sm">
          Your clinic registration (code: <strong>{submittedCode}</strong>) is now{" "}
          <strong>Pending</strong> administrator approval. You will be able to activate your
          license and sign in once approved.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Return to Sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-800">Clinic details</legend>
        <div>
          <label className="block text-sm font-medium text-slate-700">Clinic name</label>
          <input {...register("clinicName")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.clinicName && <p role="alert" className="mt-1 text-xs text-red-700">{errors.clinicName.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Clinic address</label>
          <input {...register("address")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.address && <p role="alert" className="mt-1 text-xs text-red-700">{errors.address.message}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700">City</label>
            <input {...register("city")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.city && <p role="alert" className="mt-1 text-xs text-red-700">{errors.city.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">State</label>
            <input {...register("state")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.state && <p role="alert" className="mt-1 text-xs text-red-700">{errors.state.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Pincode</label>
            <input {...register("pincode")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.pincode && <p role="alert" className="mt-1 text-xs text-red-700">{errors.pincode.message}</p>}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Clinic phone</label>
            <input {...register("clinicPhone")} placeholder="+91 9876543210" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.clinicPhone && <p role="alert" className="mt-1 text-xs text-red-700">{errors.clinicPhone.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Clinic email</label>
            <input {...register("clinicEmail")} type="email" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.clinicEmail && <p role="alert" className="mt-1 text-xs text-red-700">{errors.clinicEmail.message}</p>}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-3 border-t border-slate-100 pt-4">
        <legend className="text-sm font-semibold text-slate-800">Primary doctor &amp; admin account</legend>
        <div>
          <label className="block text-sm font-medium text-slate-700">Doctor full name</label>
          <input {...register("doctorName")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.doctorName && <p role="alert" className="mt-1 text-xs text-red-700">{errors.doctorName.message}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Doctor email</label>
            <input {...register("doctorEmail")} type="email" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.doctorEmail && <p role="alert" className="mt-1 text-xs text-red-700">{errors.doctorEmail.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Doctor mobile</label>
            <input {...register("doctorPhone")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.doctorPhone && <p role="alert" className="mt-1 text-xs text-red-700">{errors.doctorPhone.message}</p>}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Password</label>
            <input {...register("password")} type="password" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.password && <p role="alert" className="mt-1 text-xs text-red-700">{errors.password.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Confirm password</label>
            <input {...register("confirmPassword")} type="password" autoComplete="new-password" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            {errors.confirmPassword && <p role="alert" className="mt-1 text-xs text-red-700">{errors.confirmPassword.message}</p>}
          </div>
        </div>
      </fieldset>

      {serverError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {serverError}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
      >
        {isSubmitting ? "Submitting application…" : "Submit clinic registration"}
      </button>
    </form>
  );
}
