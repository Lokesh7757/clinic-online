"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Edit3,
  Eye,
  Plus,
  Power,
  Search,
  X,
} from "lucide-react";
import {
  DOSAGE_FORMS,
  MEDICINE_CATEGORIES,
  type MasterCategory,
} from "@/modules/masters/constants";
import type {
  MasterCounts,
  MasterRecord,
} from "@/modules/masters/sql-service";

const TABS: Array<{ key: MasterCategory; label: string; singular: string }> = [
  { key: "medicines", label: "Medicines", singular: "Medicine" },
  { key: "diseases", label: "Diseases", singular: "Disease" },
  { key: "symptoms", label: "Symptoms", singular: "Symptom" },
  { key: "dosages", label: "Dosages", singular: "Dosage" },
  { key: "frequencies", label: "Frequencies", singular: "Frequency" },
  { key: "routes", label: "Routes", singular: "Route" },
  { key: "food-instructions", label: "Food Instructions", singular: "Food Instruction" },
];

const EMPTY_COUNTS: MasterCounts = {
  medicines: { active: 0, inactive: 0, total: 0 },
  diseases: { active: 0, inactive: 0, total: 0 },
  symptoms: { active: 0, inactive: 0, total: 0 },
  dosages: { active: 0, inactive: 0, total: 0 },
  frequencies: { active: 0, inactive: 0, total: 0 },
  routes: { active: 0, inactive: 0, total: 0 },
  "food-instructions": { active: 0, inactive: 0, total: 0 },
};

interface DraftForm {
  name: string;
  description: string;
  genericName: string;
  brandName: string;
  category: string;
  strength: string;
  form: string;
  defaultRoute: string;
  manufacturer: string;
  icdCode: string;
  displayOrder: string;
}

function emptyDraft(): DraftForm {
  return {
    name: "",
    description: "",
    genericName: "",
    brandName: "",
    category: "",
    strength: "",
    form: "",
    defaultRoute: "",
    manufacturer: "",
    icdCode: "",
    displayOrder: "0",
  };
}

function recordToDraft(r: MasterRecord): DraftForm {
  return {
    name: r.name,
    description: r.description ?? "",
    genericName: r.genericName ?? "",
    brandName: r.brandName ?? "",
    category: r.category ?? "",
    strength: r.strength ?? "",
    form: r.form ?? "",
    defaultRoute: r.defaultRoute ?? "",
    manufacturer: r.manufacturer ?? "",
    icdCode: r.icdCode ?? "",
    displayOrder: String(r.displayOrder ?? 0),
  };
}

export function MastersClient() {
  const [activeTab, setActiveTab] = useState<MasterCategory>("medicines");
  const [counts, setCounts] = useState<MasterCounts>(EMPTY_COUNTS);
  const [items, setItems] = useState<MasterRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [medicineCategory, setMedicineCategory] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MasterRecord | null>(null);
  const [draft, setDraft] = useState<DraftForm>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // View details modal
  const [viewing, setViewing] = useState<MasterRecord | null>(null);

  // Deactivate confirmation
  const [confirmToggle, setConfirmToggle] = useState<MasterRecord | null>(null);
  const [toggling, setToggling] = useState(false);

  const currentTabMeta = TABS.find((t) => t.key === activeTab)!;
  const isOrderedRef =
    activeTab === "dosages" ||
    activeTab === "frequencies" ||
    activeTab === "routes" ||
    activeTab === "food-instructions";

  useEffect(() => {
    let active = true;
    fetch("/api/masters/counts", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { counts?: MasterCounts } | null;
        if (active && res.ok && json?.counts) setCounts(json.counts);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (search.trim()) qs.set("search", search.trim());
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (activeTab === "medicines" && medicineCategory) {
      qs.set("medicineCategory", medicineCategory);
    }

    fetch(`/api/masters/${activeTab}?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as {
          items?: MasterRecord[];
          total?: number;
          error?: { code?: string; message?: string };
        } | null;
        if (!active) return;
        if (!res.ok) {
          setError({
            code: json?.error?.code,
            message: json?.error?.message ?? "Could not load master records.",
          });
          setItems([]);
          setTotal(0);
          setLoading(false);
          return;
        }
        setError(null);
        setItems(json?.items ?? []);
        setTotal(Number(json?.total ?? 0));
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError({ message: "Could not reach the server." });
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab, search, statusFilter, medicineCategory, page, refreshTick]);

  function switchTab(next: MasterCategory) {
    setActiveTab(next);
    setPage(1);
    setSearch("");
    setStatusFilter("all");
    setMedicineCategory("");
    setNotice(null);
    setError(null);
    setLoading(true);
  }

  function openCreate() {
    setEditing(null);
    setDraft(emptyDraft());
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(record: MasterRecord) {
    setEditing(record);
    setDraft(recordToDraft(record));
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    setSaving(true);

    let payload: Record<string, unknown>;
    if (activeTab === "medicines") {
      payload = {
        name: draft.name,
        genericName: draft.genericName || null,
        brandName: draft.brandName || null,
        category: draft.category || null,
        strength: draft.strength || null,
        form: draft.form || null,
        defaultRoute: draft.defaultRoute || null,
        manufacturer: draft.manufacturer || null,
        description: draft.description || null,
      };
    } else if (activeTab === "diseases") {
      payload = {
        name: draft.name,
        icdCode: draft.icdCode || null,
        description: draft.description || null,
      };
    } else if (activeTab === "symptoms") {
      payload = {
        name: draft.name,
        description: draft.description || null,
      };
    } else {
      payload = {
        name: draft.name,
        description: draft.description || null,
        displayOrder: Number(draft.displayOrder) || 0,
      };
    }

    try {
      const url = editing
        ? `/api/masters/${activeTab}/${editing.id}`
        : `/api/masters/${activeTab}`;
      const res = await fetch(url, {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setFormError(json?.error?.message ?? "Could not save record.");
        return;
      }
      setModalOpen(false);
      setNotice(
        editing
          ? `${currentTabMeta.singular} updated.`
          : `${currentTabMeta.singular} added.`,
      );
      setRefreshTick((t) => t + 1);
    } finally {
      setSaving(false);
    }
  }

  async function executeToggleStatus(record: MasterRecord) {
    setToggling(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/masters/${activeTab}/${record.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !record.active }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setError({ message: json?.error?.message ?? "Could not update status." });
        return;
      }
      setConfirmToggle(null);
      setNotice(
        `${record.name} ${!record.active ? "activated" : "deactivated"}.`,
      );
      setRefreshTick((t) => t + 1);
    } finally {
      setToggling(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Clinic Reference Data
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">
            Masters Management
          </h1>
          <p className="text-sm text-slate-500">
            Manage reusable clinic reference information.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          Add {currentTabMeta.singular}
        </button>
      </div>

      {/* Category tabs with live SQL Server counts */}
      <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          const count = counts[tab.key]?.active ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => switchTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                active
                  ? "bg-teal-700 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  active ? "bg-teal-800 text-teal-50" : "bg-slate-100 text-slate-600"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {notice ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">
            {error.code === "MASTERS_SCHEMA_MISSING"
              ? "Masters database migration required"
              : "Unable to complete action"}
          </p>
          <p className="mt-0.5 text-xs">{error.message}</p>
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={`Search ${currentTabMeta.label.toLowerCase()}...`}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600"
          />
        </div>

        {activeTab === "medicines" ? (
          <select
            value={medicineCategory}
            onChange={(e) => {
              setMedicineCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
          >
            <option value="">All categories</option>
            {MEDICINE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        ) : null}

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as "all" | "active" | "inactive");
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600"
        >
          <option value="all">All statuses</option>
          <option value="active">Active only</option>
          <option value="inactive">Inactive only</option>
        </select>
      </div>

      {/* Data table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              {activeTab === "medicines" ? (
                <>
                  <th className="px-4 py-3">Generic / Brand</th>
                  <th className="px-4 py-3">Category / Form</th>
                  <th className="px-4 py-3">Strength</th>
                </>
              ) : activeTab === "diseases" ? (
                <>
                  <th className="px-4 py-3">ICD Code</th>
                  <th className="px-4 py-3">Description</th>
                </>
              ) : isOrderedRef ? (
                <>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Order</th>
                </>
              ) : (
                <th className="px-4 py-3">Description</th>
              )}
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Loading {currentTabMeta.label.toLowerCase()}...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No records found in {currentTabMeta.label}.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                  {activeTab === "medicines" ? (
                    <>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>{item.genericName ?? "—"}</p>
                        {item.brandName ? (
                          <p className="text-slate-400">{item.brandName}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {[item.category, item.form].filter(Boolean).join(" / ") || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {item.strength ?? "—"}
                      </td>
                    </>
                  ) : activeTab === "diseases" ? (
                    <>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {item.icdCode ?? "—"}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600">
                        {item.description ?? "—"}
                      </td>
                    </>
                  ) : isOrderedRef ? (
                    <>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600">
                        {item.description ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {item.displayOrder ?? 0}
                      </td>
                    </>
                  ) : (
                    <td className="max-w-sm truncate px-4 py-3 text-xs text-slate-600">
                      {item.description ?? "—"}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewing(item)}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title="View details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                        title="Edit"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          item.active ? setConfirmToggle(item) : void executeToggleStatus(item)
                        }
                        className={`rounded-md p-1.5 hover:bg-slate-100 ${
                          item.active ? "text-amber-700" : "text-emerald-700"
                        }`}
                        title={item.active ? "Deactivate" : "Activate"}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {total > pageSize ? (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {/* Add / Edit Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? `Edit ${currentTabMeta.singular}` : `Add ${currentTabMeta.singular}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError ? (
              <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {currentTabMeta.singular} Name <span className="text-rose-600">*</span>
                </label>
                <input
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>

              {activeTab === "medicines" ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Generic Name
                      </label>
                      <input
                        value={draft.genericName}
                        onChange={(e) => setDraft({ ...draft, genericName: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Brand Name
                      </label>
                      <input
                        value={draft.brandName}
                        onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Category
                      </label>
                      <select
                        value={draft.category}
                        onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="">Select category</option>
                        {MEDICINE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Dosage Form
                      </label>
                      <select
                        value={draft.form}
                        onChange={(e) => setDraft({ ...draft, form: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="">Select form</option>
                        {DOSAGE_FORMS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Strength
                      </label>
                      <input
                        placeholder="e.g. 500 mg"
                        value={draft.strength}
                        onChange={(e) => setDraft({ ...draft, strength: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Default Route
                      </label>
                      <input
                        placeholder="e.g. Oral"
                        value={draft.defaultRoute}
                        onChange={(e) => setDraft({ ...draft, defaultRoute: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Manufacturer
                      </label>
                      <input
                        value={draft.manufacturer}
                        onChange={(e) => setDraft({ ...draft, manufacturer: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </>
              ) : null}

              {activeTab === "diseases" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Disease Code / ICD-10 (optional)
                  </label>
                  <input
                    value={draft.icdCode}
                    onChange={(e) => setDraft({ ...draft, icdCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              ) : null}

              {isOrderedRef ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={draft.displayOrder}
                    onChange={(e) => setDraft({ ...draft, displayOrder: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* View Details Modal */}
      {viewing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{viewing.name}</h2>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-medium text-slate-900">
                  {viewing.active ? "Active" : "Inactive"}
                </dd>
              </div>
              {activeTab === "medicines" ? (
                <>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Generic Name</dt>
                    <dd className="text-slate-900">{viewing.genericName ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Brand Name</dt>
                    <dd className="text-slate-900">{viewing.brandName ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Category</dt>
                    <dd className="text-slate-900">{viewing.category ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Dosage Form</dt>
                    <dd className="text-slate-900">{viewing.form ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Strength</dt>
                    <dd className="text-slate-900">{viewing.strength ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Default Route</dt>
                    <dd className="text-slate-900">{viewing.defaultRoute ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Manufacturer</dt>
                    <dd className="text-slate-900">{viewing.manufacturer ?? "—"}</dd>
                  </div>
                </>
              ) : null}
              {activeTab === "diseases" ? (
                <div className="flex justify-between">
                  <dt className="text-slate-500">ICD Code</dt>
                  <dd className="font-mono text-slate-900">{viewing.icdCode ?? "—"}</dd>
                </div>
              ) : null}
              {isOrderedRef ? (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Display Order</dt>
                  <dd className="text-slate-900">{viewing.displayOrder ?? 0}</dd>
                </div>
              ) : null}
              <div className="border-t border-slate-100 pt-2">
                <dt className="text-xs text-slate-500">Description</dt>
                <dd className="mt-0.5 text-slate-800">{viewing.description ?? "—"}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-xs text-slate-500">
                <span>Created {viewing.createdAt.slice(0, 10)}</span>
                <span>Updated {viewing.updatedAt.slice(0, 10)}</span>
              </div>
            </dl>
          </div>
        </div>
      ) : null}

      {/* Deactivate Confirmation Modal */}
      {confirmToggle ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">
              Deactivate {currentTabMeta.singular}?
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              <strong>{confirmToggle.name}</strong> will be hidden from active pickers. Existing
              consultations and historical records remain untouched.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmToggle(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={toggling}
                onClick={() => void executeToggleStatus(confirmToggle)}
                className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {toggling ? "Updating..." : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
