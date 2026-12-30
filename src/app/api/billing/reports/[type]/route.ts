import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { csvCell, getFinancialReport } from "@/modules/billing/advanced-sql-service";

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
    await requirePermission("billing.view");
    const { type } = await context.params;
    const { searchParams } = new URL(request.url);
    const today = new Date().toISOString().slice(0, 10);
    const from = searchParams.get("from") ?? today;
    const to = searchParams.get("to") ?? today;
    const format = searchParams.get("format") ?? "json";

    const rows = await getFinancialReport(type, from, to);
    if (format === "csv") {
      return new NextResponse(toCsv(rows as Record<string, unknown>[]), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="billing-${type}-report.csv"`,
        },
      });
    }
    return NextResponse.json({ type, from, to, rows });
  } catch (error) {
    return errorResponse(error);
  }
}
