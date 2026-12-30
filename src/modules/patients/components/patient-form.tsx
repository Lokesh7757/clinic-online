"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { patientCreateSchema } from "@/lib/validation/phase1";

type FormValues = z.input<typeof patientCreateSchema>;

interface DuplicateCandidate {
  id: string;
  patientNumber: string;
  fullName: string;
  phone: string;
  gender: string;
  age: number | null;
}

export function PatientRegistrationForm() {
  const router = useRouter();
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [pendingValues, setPendingValues] = useState<FormValues | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(patientCreateSchema),
    defaultValues: { gender: "MALE", bloodGroup: "UNKNOWN" },
  });

  async function submitToApi(values: FormValues, confirmDuplicate = false) {
    setServerError(null);
    const res = await fetch("/api/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...values, confirmDuplicate }),
    });
    const data = (await res.json()) as {
      patient?: { id: string };
      duplicates?: DuplicateCandidate[];
      warning?: string;
      error?: { message?: string };
    };

    if (res.status === 409 && data.warning === "DUPLICATE_CANDIDATES" && data.duplicates) {
      setDuplicates(data.duplicates);
      setPendingValues(values);
      return;
    }

    if (!res.ok || !data.patient) {
      setServerError(data.error?.message ?? "Could not register patient.");
      return;
    }

    router.push(`/patients/${data.patient.id}`);
  }

  return (
    <form
      onSubmit={handleSubmit((values) => submitToApi(values, false))}
      className="space-y-5 rounded-xl border border-slate-200 bg-white p-6"
    >
      {duplicates.length > 0 && pendingValues && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Potential duplicate patient(s) detected</p>
          <p className="mt-1">
            A matching phone number or name was found. Matching phone numbers can belong to family
            members, so verify before proceeding.
          </p>
          <ul className="mt-3 space-y-1">
            {duplicates.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded bg-white px-3 py-1.5">
                <span>
                  <strong>{d.fullName}</strong> ({d.patientNumber}) — {d.phone}
                </span>
                <Link href={`/patients/${d.id}`} className="text-xs font-medium text-teal-700 hover:underline">
                  View profile
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => submitToApi(pendingValues, true)}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
            >
              Confirm &amp; create new patient
            </button>
            <button
              type="button"
              onClick={() => {
                setDuplicates([]);
                setPendingValues(null);
              }}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700">Full name *</label>
          <input {...register("fullName")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.fullName && <p role="alert" className="mt-1 text-xs text-red-700">{errors.fullName.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Gender *</label>
          <select {...register("gender")} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
            <option value="UNKNOWN">Prefer not to say</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Blood group</label>
          <select {...register("bloodGroup")} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="UNKNOWN">Unknown</option>
            <option value="A+">A+</option>
            <option value="A-">A-</option>
            <option value="B+">B+</option>
            <option value="B-">B-</option>
            <option value="AB+">AB+</option>
            <option value="AB-">AB-</option>
            <option value="O+">O+</option>
            <option value="O-">O-</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Date of birth</label>
          <input {...register("dateOfBirth")} type="date" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.dateOfBirth && <p role="alert" className="mt-1 text-xs text-red-700">{errors.dateOfBirth.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Age (years)</label>
          <input {...register("age")} type="number" min={0} max={130} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Mobile number *</label>
          <input {...register("phone")} placeholder="9876543210" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.phone && <p role="alert" className="mt-1 text-xs text-red-700">{errors.phone.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Alternate mobile</label>
          <input {...register("alternatePhone")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          {errors.alternatePhone && <p role="alert" className="mt-1 text-xs text-red-700">{errors.alternatePhone.message}</p>}
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700">Address</label>
          <input {...register("address")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">City</label>
          <input {...register("city")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">State / Pincode</label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <input {...register("state")} placeholder="Maharashtra" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input {...register("pincode")} placeholder="422001" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700">Emergency contact</label>
          <input {...register("emergencyContact")} placeholder="Name & phone number" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700">General medical history</label>
          <textarea {...register("generalMedicalHistory")} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700">Additional remarks</label>
          <textarea {...register("additionalRemarks")} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>

      {serverError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {serverError}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {isSubmitting ? "Registering…" : "Register Patient"}
        </button>
        <Link href="/patients" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Cancel
        </Link>
      </div>
    </form>
  );
}
