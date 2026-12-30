"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BLOOD_GROUPS,
  PATIENT_GENDERS,
  calculateAgeYears,
  formatGenderLabel,
  patientBaseSchema,
} from "@/modules/patients/schemas";
import type { DuplicateCandidate, PatientGender, PatientRecord } from "@/modules/patients/types";

type PatientFormState = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: PatientGender;
  phone: string;
  email: string;
  address: string;
  bloodGroup: string;
  emergencyContact: string;
  allergies: string;
  notes: string;
};

type PatientFormDialogProps = {
  open: boolean;
  mode: "create" | "edit";
  initialPatient?: PatientRecord | null;
  onClose: () => void;
  onSaved: (patient: PatientRecord) => void;
};

function buildInitialState(patient?: PatientRecord | null): PatientFormState {
  return {
    firstName: patient?.firstName ?? "",
    lastName: patient?.lastName ?? "",
    dateOfBirth: patient?.dateOfBirth ?? "",
    gender: patient?.gender ?? "UNKNOWN",
    phone: patient?.phone ?? "",
    email: patient?.email ?? "",
    address: patient?.address ?? "",
    bloodGroup: patient?.bloodGroup ?? "",
    emergencyContact: patient?.emergencyContact ?? "",
    allergies: patient?.allergies ?? "",
    notes: patient?.notes ?? "",
  };
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function PatientFormDialog(props: PatientFormDialogProps) {
  if (!props.open) return null;
  const resetKey = `${props.mode}-${props.initialPatient?.id ?? "new"}-${props.initialPatient?.updatedAt ?? ""}`;
  return <PatientFormDialogInner key={resetKey} {...props} />;
}

function PatientFormDialogInner({
  mode,
  initialPatient,
  onClose,
  onSaved,
}: PatientFormDialogProps) {
  const [form, setForm] = useState<PatientFormState>(() => buildInitialState(initialPatient));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateCandidates, setDuplicateCandidates] = useState<DuplicateCandidate[]>([]);
  const [duplicatesAcknowledged, setDuplicatesAcknowledged] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  const liveAge = form.dateOfBirth ? calculateAgeYears(form.dateOfBirth) : null;
  const maxDate = getTodayDateString();

  function updateField<K extends keyof PatientFormState>(key: K, value: PatientFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (mode === "create" && (key === "firstName" || key === "lastName" || key === "phone" || key === "dateOfBirth")) {
      setDuplicatesAcknowledged(false);
      setDuplicateCandidates([]);
    }
  }

  async function persistPatient(payload: Record<string, unknown>) {
    setSubmitting(true);
    setFormError(null);

    try {
      const url = mode === "create" ? "/api/patients" : `/api/patients/${initialPatient?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const bodyPayload =
        mode === "edit" && initialPatient?.updatedAt
          ? { ...payload, expectedUpdatedAt: initialPatient.updatedAt }
          : payload;
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (data?.error?.fields && typeof data.error.fields === "object") {
          setFieldErrors(data.error.fields);
        }
        setFormError(data?.error?.message ?? "Could not save patient record.");
        return;
      }

      if (data?.patient) {
        onSaved(data.patient as PatientRecord);
      }
    } catch {
      setFormError("Network error while saving patient. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = patientBaseSchema.safeParse(form);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] ? String(issue.path[0]) : "form";
        if (!errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields before continuing.");
      return;
    }

    if (mode === "create" && !duplicatesAcknowledged) {
      setCheckingDuplicates(true);
      try {
        const dupRes = await fetch("/api/patients/duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: parsed.data.firstName,
            lastName: parsed.data.lastName,
            phone: parsed.data.phone,
            dateOfBirth: parsed.data.dateOfBirth,
          }),
        });

        if (dupRes.ok) {
          const dupData = await dupRes.json();
          const candidates = Array.isArray(dupData?.candidates)
            ? (dupData.candidates as DuplicateCandidate[])
            : [];
          if (candidates.length > 0) {
            setDuplicateCandidates(candidates);
            return;
          }
        }
      } catch {
        // Proceed gracefully if duplicate pre-check fails transiently.
      } finally {
        setCheckingDuplicates(false);
      }
    }

    await persistPatient(parsed.data);
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-form-title"
    >
      <div className="relative my-8 w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 id="patient-form-title" className="text-lg font-semibold text-slate-900">
              {mode === "create" ? "Add New Patient" : "Edit Patient Details"}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {mode === "create"
                ? "A permanent patient number will be generated automatically."
                : `Patient Number: ${initialPatient?.patientNumber ?? ""} (permanent)${
                    initialPatient?.updatedAt
                      ? ` · Last updated ${new Date(initialPatient.updatedAt).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : ""
                  }`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close patient form"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[75vh] overflow-y-auto px-6 py-5">
          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {formError}
            </div>
          )}

          {duplicateCandidates.length > 0 && !duplicatesAcknowledged && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Possible existing patient found</p>
                  <p className="mt-1 text-amber-900">
                    Review matching records below before creating a new patient. Family members may share a mobile number.
                  </p>
                  <ul className="mt-3 space-y-2">
                    {duplicateCandidates.map((candidate) => (
                      <li
                        key={candidate.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">
                            {candidate.fullName}{" "}
                            <span className="text-xs font-normal text-slate-500">
                              ({candidate.patientNumber})
                            </span>
                            {candidate.archivedAt && (
                              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                                Archived
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-600">
                            {[
                              candidate.phone ?? "No mobile",
                              formatGenderLabel(candidate.gender),
                              candidate.ageYears !== null ? `${candidate.ageYears} yrs` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {candidate.matchReasons?.length > 0 && (
                            <p className="mt-0.5 text-xs font-medium text-amber-800">
                              Matched: {candidate.matchReasons.join(", ")}
                            </p>
                          )}
                        </div>
                        <Link
                          href={`/patients/${candidate.id}`}
                          onClick={onClose}
                          className="inline-flex items-center gap-1 rounded-md border border-teal-700 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
                        >
                          Open record
                          <ExternalLink size={12} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDuplicatesAcknowledged(true);
                        setDuplicateCandidates([]);
                      }}
                    >
                      This is a different patient — continue
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="patient-first-name" className="block text-sm font-medium text-slate-700">
                First name <span className="text-red-600">*</span>
              </label>
              <input
                id="patient-first-name"
                type="text"
                required
                maxLength={100}
                value={form.firstName}
                onChange={(e) => updateField("firstName", e.target.value)}
                placeholder="e.g. Rajesh"
                className={inputClass}
              />
              {fieldErrors.firstName && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.firstName}</p>
              )}
            </div>

            <div>
              <label htmlFor="patient-last-name" className="block text-sm font-medium text-slate-700">
                Last name
              </label>
              <input
                id="patient-last-name"
                type="text"
                maxLength={100}
                value={form.lastName}
                onChange={(e) => updateField("lastName", e.target.value)}
                placeholder="e.g. Sharma"
                className={inputClass}
              />
              {fieldErrors.lastName && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.lastName}</p>
              )}
            </div>

            <div>
              <label htmlFor="patient-phone" className="block text-sm font-medium text-slate-700">
                Mobile number
              </label>
              <input
                id="patient-phone"
                type="tel"
                maxLength={32}
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                placeholder="e.g. +91 9876543210"
                className={inputClass}
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.phone}</p>
              )}
            </div>

            <div>
              <label htmlFor="patient-gender" className="block text-sm font-medium text-slate-700">
                Gender
              </label>
              <select
                id="patient-gender"
                value={form.gender}
                onChange={(e) => updateField("gender", e.target.value as PatientGender)}
                className={inputClass}
              >
                {PATIENT_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {formatGenderLabel(g)}
                  </option>
                ))}
              </select>
              {fieldErrors.gender && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.gender}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="patient-dob" className="block text-sm font-medium text-slate-700">
                  Date of birth
                </label>
                {liveAge !== null && (
                  <span className="text-xs font-medium text-teal-700">Age: {liveAge} yrs</span>
                )}
              </div>
              <input
                id="patient-dob"
                type="date"
                max={maxDate}
                value={form.dateOfBirth}
                onChange={(e) => updateField("dateOfBirth", e.target.value)}
                className={inputClass}
              />
              {fieldErrors.dateOfBirth && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.dateOfBirth}</p>
              )}
            </div>

            <div>
              <label htmlFor="patient-blood-group" className="block text-sm font-medium text-slate-700">
                Blood group
              </label>
              <select
                id="patient-blood-group"
                value={form.bloodGroup}
                onChange={(e) => updateField("bloodGroup", e.target.value)}
                className={inputClass}
              >
                <option value="">Not specified</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
              {fieldErrors.bloodGroup && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.bloodGroup}</p>
              )}
            </div>

            <div>
              <label htmlFor="patient-email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="patient-email"
                type="email"
                maxLength={254}
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder="name@example.com"
                className={inputClass}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="patient-emergency" className="block text-sm font-medium text-slate-700">
                Emergency contact
              </label>
              <input
                id="patient-emergency"
                type="text"
                maxLength={150}
                value={form.emergencyContact}
                onChange={(e) => updateField("emergencyContact", e.target.value)}
                placeholder="Name / relation / mobile"
                className={inputClass}
              />
              {fieldErrors.emergencyContact && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.emergencyContact}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="patient-address" className="block text-sm font-medium text-slate-700">
                Address
              </label>
              <textarea
                id="patient-address"
                rows={2}
                maxLength={500}
                value={form.address}
                onChange={(e) => updateField("address", e.target.value)}
                placeholder="Street, area, city"
                className={inputClass}
              />
              {fieldErrors.address && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.address}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="patient-allergies" className="block text-sm font-medium text-slate-700">
                Allergies
              </label>
              <textarea
                id="patient-allergies"
                rows={2}
                maxLength={4000}
                value={form.allergies}
                onChange={(e) => updateField("allergies", e.target.value)}
                placeholder="Known drug, food, or environmental allergies"
                className={inputClass}
              />
              {fieldErrors.allergies && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.allergies}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="patient-notes" className="block text-sm font-medium text-slate-700">
                Relevant medical history
              </label>
              <textarea
                id="patient-notes"
                rows={3}
                maxLength={8000}
                value={form.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder="Chronic conditions, past surgeries, ongoing medications"
                className={inputClass}
              />
              {fieldErrors.notes && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.notes}</p>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || checkingDuplicates}>
              {checkingDuplicates
                ? "Checking duplicates…"
                : submitting
                  ? "Saving…"
                  : mode === "create"
                    ? "Register patient"
                    : "Save changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
