"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Archive, ChevronLeft, ChevronRight, Download, Eye, RotateCcw, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BLOOD_GROUPS,
  CLINIC_TIMEZONE,
  PATIENT_GENDERS,
  formatGenderLabel,
} from "@/modules/patients/schemas";
import type {
  PatientListResponse,
  PatientRecord,
  PatientSortBy,
  PatientStatsResponse,
  PatientStatusFilter,
  SortDirection,
} from "@/modules/patients/types";
import { PatientFormDialog } from "./patient-form-dialog";

const PAGE_SIZE = 20;

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    timeZone: CLINIC_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function PatientsClient() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PatientStatusFilter>("active");
  const [gender, setGender] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [registeredFrom, setRegisteredFrom] = useState("");
  const [registeredTo, setRegisteredTo] = useState("");
  const [sortBy, setSortBy] = useState<PatientSortBy>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<PatientListResponse | null>(null);
  const [stats, setStats] = useState<PatientStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<PatientRecord | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    patient: PatientRecord;
    action: "archive" | "restore";
  } | null>(null);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const buildFilterParams = useCallback(
    (includePagination: boolean) => {
      const params = new URLSearchParams({
        status,
        sortBy,
        sortDir,
      });
      if (includePagination) {
        params.set("page", String(page));
        params.set("pageSize", String(PAGE_SIZE));
      }
      if (search) params.set("search", search);
      if (gender) params.set("gender", gender);
      if (bloodGroup) params.set("bloodGroup", bloodGroup);
      if (registeredFrom) params.set("registeredFrom", registeredFrom);
      if (registeredTo) params.set("registeredTo", registeredTo);
      return params;
    },
    [status, sortBy, sortDir, page, search, gender, bloodGroup, registeredFrom, registeredTo],
  );

  const fetchStats = useCallback(async () => {
    try {
      const response = await fetch("/api/patients/stats", { cache: "no-store" });
      if (!response.ok) return;
      const json = (await response.json()) as PatientStatsResponse;
      setStats(json);
    } catch {
      // Non-blocking: list view remains usable even if stats call fails.
    }
  }, []);

  const fetchPatients = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = buildFilterParams(true);
      const response = await fetch(`/api/patients?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await response.json().catch(() => null);

      if (!response.ok) {
        setError(json?.error?.message ?? "Could not load patients.");
        return;
      }

      setData(json as PatientListResponse);
    } catch {
      setError("Network error while loading patients.");
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    let active = true;
    const params = buildFilterParams(true);

    fetch(`/api/patients?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = await response.json().catch(() => null);
        if (!active) return;
        if (!response.ok) {
          setError(json?.error?.message ?? "Could not load patients.");
          return;
        }
        setError(null);
        setData(json as PatientListResponse);
      })
      .catch(() => {
        if (active) setError("Network error while loading patients.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildFilterParams]);

  useEffect(() => {
    let active = true;

    fetch("/api/patients/stats", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || !active) return;
        const json = (await response.json()) as PatientStatsResponse;
        if (active) setStats(json);
      })
      .catch(() => {
        // Non-blocking: list view remains usable even if stats call fails.
      });

    return () => {
      active = false;
    };
  }, []);

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("active");
    setGender("");
    setBloodGroup("");
    setRegisteredFrom("");
    setRegisteredTo("");
    setSortBy("createdAt");
    setSortDir("desc");
    setPage(1);
  }

  const hasActiveFilters = Boolean(
    search || status !== "active" || gender || bloodGroup || registeredFrom || registeredTo || sortBy !== "createdAt" || sortDir !== "desc",
  );

  const exportUrl = `/api/patients/export?${buildFilterParams(false).toString()}`;

  async function handleConfirmStatusChange() {
    if (!confirmAction) return;
    setActing(true);
    setError(null);
    setNotice(null);

    try {
      const { patient, action } = confirmAction;
      const response = await fetch(`/api/patients/${patient.id}/${action}`, {
        method: "POST",
      });
      const json = await response.json().catch(() => null);

      if (!response.ok) {
        setError(json?.error?.message ?? `Could not ${action} patient.`);
        return;
      }

      setConfirmAction(null);
      setNotice(
        action === "archive"
          ? `Archived ${patient.fullName} (${patient.patientNumber}).`
          : `Restored ${patient.fullName} (${patient.patientNumber}).`,
      );
      await fetchPatients();
      await fetchStats();
    } catch {
      setError("Network error while updating patient status.");
    } finally {
      setActing(false);
    }
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const startRow = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endRow = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-700">OPD WORKSPACE</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">Patients</h1>
          <p className="mt-2 text-slate-500">Patient registration and longitudinal records.</p>
        </div>
        <Button
          onClick={() => {
            setEditingPatient(null);
            setDialogOpen(true);
          }}
        >
          <UserPlus size={16} />
          Add New Patient
        </Button>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-medium text-teal-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {stats && (
        <section aria-label="Patient statistics" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Active Patients", value: stats.totalActive },
            { label: "Archived", value: stats.totalArchived },
            { label: "New Today", value: stats.registeredToday },
            { label: "New This Month", value: stats.registeredThisMonth },
            { label: "Returning Today", value: stats.returningPatientsToday },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{item.value}</p>
            </div>
          ))}
        </section>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white">
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by patient no., name, or mobile…"
                aria-label="Search patients"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(["active", "archived", "all"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setStatus(tab);
                      setPage(1);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      status === tab
                        ? "bg-white text-teal-800 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <a
                href={exportUrl}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download size={14} />
                Export CSV
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by gender"
              value={gender}
              onChange={(e) => {
                setGender(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
            >
              <option value="">All genders</option>
              {PATIENT_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {formatGenderLabel(g)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by blood group"
              value={bloodGroup}
              onChange={(e) => {
                setBloodGroup(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
            >
              <option value="">All blood groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Registered from date"
              value={registeredFrom}
              onChange={(e) => {
                setRegisteredFrom(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              aria-label="Registered to date"
              value={registeredTo}
              onChange={(e) => {
                setRegisteredTo(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
            />

            <select
              aria-label="Sort patients"
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [nextField, nextDir] = e.target.value.split(":") as [PatientSortBy, SortDirection];
                setSortBy(nextField);
                setSortDir(nextDir);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="createdAt:asc">Oldest first</option>
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="patientNumber:desc">Patient No. (high–low)</option>
              <option value="patientNumber:asc">Patient No. (low–high)</option>
              <option value="updatedAt:desc">Recently updated</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-teal-700 hover:bg-teal-50"
              >
                <X size={13} />
                Clear filters
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-base font-medium text-slate-900">
              {search ? "No matching patients found" : "No patients yet"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {search
                ? "Try a different patient number, name, or mobile number."
                : status === "archived"
                  ? "Archived patient records will appear here."
                  : "Click Add New Patient to register the first patient."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs font-medium text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Patient No.</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Mobile</th>
                    <th className="px-4 py-3">Gender</th>
                    <th className="px-4 py-3">Age</th>
                    <th className="px-4 py-3">Registered</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((patient) => (
                    <tr key={patient.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-teal-800">
                        {patient.patientNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <Link href={`/patients/${patient.id}`} className="hover:text-teal-700 hover:underline">
                          {patient.fullName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{patient.phone ?? "—"}</td>
                      <td className="px-4 py-3 text-slate-600">{formatGenderLabel(patient.gender)}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {patient.ageYears !== null ? `${patient.ageYears} yrs` : "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(patient.createdAt)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            patient.archivedAt
                              ? "bg-slate-100 text-slate-600"
                              : "bg-teal-50 text-teal-800"
                          }`}
                        >
                          {patient.archivedAt ? "Archived" : "Active"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/patients/${patient.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye size={13} />
                            View
                          </Link>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setConfirmAction({
                                patient,
                                action: patient.archivedAt ? "restore" : "archive",
                              })
                            }
                            className="text-xs"
                          >
                            {patient.archivedAt ? (
                              <>
                                <RotateCcw size={13} />
                                Restore
                              </>
                            ) : (
                              <>
                                <Archive size={13} />
                                Archive
                              </>
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {items.map((patient) => (
                <article key={patient.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-medium text-teal-800">
                        {patient.patientNumber}
                      </p>
                      <Link
                        href={`/patients/${patient.id}`}
                        className="mt-0.5 block font-semibold text-slate-900"
                      >
                        {patient.fullName}
                      </Link>
                    </div>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        patient.archivedAt
                          ? "bg-slate-100 text-slate-600"
                          : "bg-teal-50 text-teal-800"
                      }`}
                    >
                      {patient.archivedAt ? "Archived" : "Active"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {[
                      patient.phone ?? "No mobile",
                      formatGenderLabel(patient.gender),
                      patient.ageYears !== null ? `${patient.ageYears} yrs` : null,
                      `Reg. ${formatDate(patient.createdAt)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Link
                      href={`/patients/${patient.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
                    >
                      <Eye size={13} />
                      View
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setConfirmAction({
                          patient,
                          action: patient.archivedAt ? "restore" : "archive",
                        })
                      }
                      className="text-xs"
                    >
                      {patient.archivedAt ? "Restore" : "Archive"}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
          <span>
            {total === 0 ? "0 patients" : `Showing ${startRow}–${endRow} of ${total} patients`}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
              Previous
            </Button>
            <span className="px-2 font-medium">
              Page {page} of {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </section>

      <PatientFormDialog
        open={dialogOpen}
        mode={editingPatient ? "edit" : "create"}
        initialPatient={editingPatient}
        onClose={() => {
          setDialogOpen(false);
          setEditingPatient(null);
        }}
        onSaved={(saved) => {
          setDialogOpen(false);
          setEditingPatient(null);
          setNotice(
            editingPatient
              ? `Updated ${saved.fullName} (${saved.patientNumber}).`
              : `Registered ${saved.fullName} with patient number ${saved.patientNumber}.`,
          );
          setPage(1);
          void fetchPatients();
        }}
      />

      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-status-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 id="confirm-status-title" className="text-lg font-semibold text-slate-900">
              {confirmAction.action === "archive" ? "Archive patient record?" : "Restore patient record?"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {confirmAction.action === "archive"
                ? `${confirmAction.patient.fullName} (${confirmAction.patient.patientNumber}) will be marked as archived. All historical visits and consultations remain preserved and can be restored anytime.`
                : `${confirmAction.patient.fullName} (${confirmAction.patient.patientNumber}) will be restored to the active patient list.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={acting}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={confirmAction.action === "archive" ? "danger" : "primary"}
                disabled={acting}
                onClick={() => void handleConfirmStatusChange()}
              >
                {acting
                  ? "Updating…"
                  : confirmAction.action === "archive"
                    ? "Confirm Archive"
                    : "Confirm Restore"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
