import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import {
  getDailyCashClosingPreview,
  submitDailyCashClosing,
} from "@/modules/billing/advanced-sql-service";

export async function GET(request: NextRequest) {
  try {
    await requirePermission("billing.view");
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
    const preview = await getDailyCashClosingPreview(date);
    return NextResponse.json(preview);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("billing.cash_close");
    const body = await request.json();
    const closing = await submitDailyCashClosing(body, user.id);
    return NextResponse.json({ closing }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
