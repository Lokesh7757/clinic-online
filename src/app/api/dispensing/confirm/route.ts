import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { confirmDispensing } from "@/modules/dispensing/sql-service";

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("dispensing.create");
    const body = await request.json();
    const result = await confirmDispensing(body, user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
