"use client";

import { useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";

interface UploadedAsset {
  assetType: "clinic-logo" | "doctor-signature";
  fileName: string;
  previewUrl: string;
  fileSize: number;
}

export function BrandingAssetsUploader() {
  const [logo, setLogo] = useState<UploadedAsset | null>(null);
  const [signature, setSignature] = useState<UploadedAsset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function handleUpload(assetType: "clinic-logo" | "doctor-signature", file: File | null) {
    if (!file) return;
    setError(null);
    setBusy(assetType);
    try {
      const form = new FormData();
      form.append("assetType", assetType);
      form.append("file", file);
      const res = await fetch("/api/localization/branding-assets", {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Upload failed.");
        return;
      }
      const asset: UploadedAsset = {
        assetType,
        fileName: json.fileName,
        previewUrl: json.previewUrl,
        fileSize: json.fileSize,
      };
      if (assetType === "clinic-logo") setLogo(asset);
      else setSignature(asset);
    } catch {
      setError("Network error while uploading branding image.");
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete(asset: UploadedAsset) {
    setError(null);
    setBusy(asset.assetType);
    try {
      const res = await fetch("/api/localization/branding-assets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetType: asset.assetType, fileName: asset.fileName }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setError(json?.error?.message ?? "Delete failed.");
        return;
      }
      if (asset.assetType === "clinic-logo") setLogo(null);
      else setSignature(null);
    } catch {
      setError("Network error while deleting branding image.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Clinic Logo &amp; Doctor Signature Uploads
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Accepts validated PNG or JPG images up to 2 MB. Stored locally with UUID filenames and
          clinic-scoped access. Already finalized prescriptions keep their original snapshots.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {(
          [
            { key: "clinic-logo", label: "Clinic Logo", asset: logo },
            { key: "doctor-signature", label: "Doctor Signature", asset: signature },
          ] as const
        ).map(({ key, label, asset }) => (
          <div key={key} className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-sm font-medium text-slate-800">{label}</p>
            {asset ? (
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.previewUrl}
                  alt={`${label} preview`}
                  className="max-h-24 rounded border border-slate-200 bg-white object-contain p-1"
                />
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{Math.round(asset.fileSize / 1024)} KB</span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(asset)}
                    disabled={busy === key}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-xs font-medium text-slate-600 hover:border-teal-400 hover:text-teal-700">
                <ImagePlus size={16} />
                {busy === key ? "Uploading…" : `Upload ${label} (PNG/JPG)`}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => void handleUpload(key, e.target.files?.[0] ?? null)}
                />
              </label>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
