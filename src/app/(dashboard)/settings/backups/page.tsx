import type { Metadata } from "next";
import { BackupsClient } from "@/modules/system/components/backups-client";

export const metadata: Metadata = { title: "Backup & Recovery" };

export default function BackupsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <BackupsClient />
    </div>
  );
}
