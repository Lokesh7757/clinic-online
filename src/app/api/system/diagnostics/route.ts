import { NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { generateDiagnosticReport } from "@/lib/ops/diagnostics";

export async function GET() {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can export diagnostics.", "FORBIDDEN", 403);
    }

    const report = await generateDiagnosticReport();
    return NextResponse.json(report, {
      headers: {
        "Content-Disposition": 'attachment; filename="clinic-diagnostic-report.json"',
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
