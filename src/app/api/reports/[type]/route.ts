import { NextRequest, NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { csvCell } from "@/lib/format";
import { requirePermission } from "@/lib/require-user";
import { resolveReportDateRange } from "@/modules/reports/date-range";
import {
  getConsultationReport,
  getDashboardReport,
  getFinancialReportSummary,
  getInventoryReport,
  getOpdReport,
  getPatientReport,
} from "@/modules/reports/sql-service";

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]!);
  return [
    headers.map(csvCell).join(","),
    ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(",")),
  ].join("\r\n");
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> },
) {
  try {
    const { type } = await context.params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") ?? "json";
    const range = resolveReportDateRange(
      searchParams.get("preset"),
      searchParams.get("from"),
      searchParams.get("to"),
    );

    let payload: Record<string, unknown>;
    let csvRows: Record<string, unknown>[] = [];

    switch (type) {
      case "dashboard": {
        await requirePermission("reports.view");
        const data = await getDashboardReport(range);
        payload = data as unknown as Record<string, unknown>;
        csvRows = [data as unknown as Record<string, unknown>];
        break;
      }
      case "patients": {
        await requirePermission("patients.view");
        const data = await getPatientReport(range);
        payload = data as unknown as Record<string, unknown>;
        csvRows = data.rows as Record<string, unknown>[];
        break;
      }
      case "opd": {
        await requirePermission("opd.view");
        const data = await getOpdReport(range, searchParams.get("status"));
        payload = data as unknown as Record<string, unknown>;
        csvRows = data.rows as Record<string, unknown>[];
        break;
      }
      case "consultations": {
        await requirePermission("consultations.view");
        const data = await getConsultationReport(range);
        payload = data as unknown as Record<string, unknown>;
        csvRows = data.rows as Record<string, unknown>[];
        break;
      }
      case "inventory": {
        await requirePermission("inventory.view");
        const data = await getInventoryReport(Number(searchParams.get("alertDays") ?? 30));
        payload = data as unknown as Record<string, unknown>;
        csvRows = data.rows as Record<string, unknown>[];
        break;
      }
      case "financial": {
        await requirePermission("billing.view");
        const data = await getFinancialReportSummary(range, searchParams.get("method"));
        payload = data as unknown as Record<string, unknown>;
        csvRows = data.rows as Record<string, unknown>[];
        break;
      }
      default:
        throw new AppError("Unknown report type.", "INVALID_REPORT_TYPE", 404);
    }

    if (format === "csv") {
      return new NextResponse(toCsv(csvRows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="clinic-${type}-report.csv"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
