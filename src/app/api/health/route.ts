import { NextResponse } from "next/server";
import { checkOverallHealth } from "@/lib/ops/health";

export async function GET() {
  const report = await checkOverallHealth();
  const statusCode = report.status === "unavailable" ? 503 : 200;
  return NextResponse.json(report, { status: statusCode });
}
