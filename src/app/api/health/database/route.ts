import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/lib/ops/health";

export async function GET() {
  const report = await checkDatabaseHealth();
  const statusCode = report.status === "unavailable" ? 503 : 200;
  return NextResponse.json(report, { status: statusCode });
}
