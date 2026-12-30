"use client";

import { useEffect, useState } from "react";
import type { DosageForm } from "@/types/phase2";

export interface MedicineOption {
  id: string;
  medicineName: string;
  strength: string | null;
  dosageForm: DosageForm;
  companyName?: string;
  isActive: boolean;
}

export function MedicineSelect({
  value,
  onSelect,
  includeInactive = false,
}: {
  value: string;
  onSelect: (medicine: MedicineOption | null) => void;
  includeInactive?: boolean;
}) {
  const [options, setOptions] = useState<MedicineOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await fetch(`/api/medicines?activeOnly=${includeInactive ? "false" : "true"}`);
      if (res.ok) {
        const json = (await res.json()) as { medicines?: MedicineOption[] };
        if (!cancelled) setOptions(json.medicines ?? []);
      }
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [includeInactive]);

  return (
    <select
      value={value}
      disabled={loading}
      onChange={(e) => {
        const found = options.find((m) => m.id === e.target.value) ?? null;
        onSelect(found);
      }}
      aria-label="Select medicine"
      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
    >
      <option value="">{loading ? "Loading medicines…" : "Select active medicine"}</option>
      {options.map((m) => (
        <option key={m.id} value={m.id}>
          {m.medicineName}
          {m.strength ? ` ${m.strength}` : ""} ({m.dosageForm})
          {m.companyName ? ` — ${m.companyName}` : ""}
        </option>
      ))}
    </select>
  );
}
