import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { getPatientOutstandingLedger } from "@/modules/billing/advanced-sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("billing.view");
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const ledger = await getPatientOutstandingLedger(search);
    return NextResponse.json({ ledger });
  } catch (error) {
    return errorResponse(error);
  }
}
