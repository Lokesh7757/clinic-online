import { NextResponse } from "next/server";
import { checkLicensingHealth } from "@/lib/ops/health";

export async function GET() {
  const report = checkLicensingHealth();
  return NextResponse.json(report, { status: 200 });
}
