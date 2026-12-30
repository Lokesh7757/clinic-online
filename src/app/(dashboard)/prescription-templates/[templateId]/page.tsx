import type { Metadata } from "next";
import { TemplateEditorClient } from "@/modules/localization/components/template-editor-client";

export const metadata: Metadata = { title: "Edit Prescription Template" };

export default async function EditPrescriptionTemplatePage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const { templateId } = await params;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <p className="text-sm font-medium text-teal-700">PRESCRIPTION TEMPLATES</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Edit Template</h1>
        <p className="mt-1 text-sm text-slate-500">
          Updating a template does not alter historical prescriptions.
        </p>
      </div>
      <TemplateEditorClient templateId={templateId} />
    </div>
  );
}
