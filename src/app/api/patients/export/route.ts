import { ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { exportPatientsCsv } from "@/modules/patients/service";

export async function GET(request: Request) {
  try {
    await requirePermission("patients.view");
    const { searchParams } = new URL(request.url);
    const { csv, filename } = await exportPatientsCsv({
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      gender: searchParams.get("gender") ?? undefined,
      bloodGroup: searchParams.get("bloodGroup") ?? undefined,
      registeredFrom: searchParams.get("registeredFrom") ?? undefined,
      registeredTo: searchParams.get("registeredTo") ?? undefined,
      sortBy: searchParams.get("sortBy") ?? undefined,
      sortDir: searchParams.get("sortDir") ?? undefined,
    });

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: { code: "VALIDATION_ERROR", message: "Invalid export filter parameters." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
