import type { Metadata } from "next";
import { UpdatesClient } from "@/modules/system/components/updates-client";

export const metadata: Metadata = { title: "Application Updates" };

export default function UpdatesPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <UpdatesClient />
    </div>
  );
}
