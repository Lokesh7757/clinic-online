import { NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getCurrentUpdateStatus } from "@/lib/ops/updates";

export async function GET() {
  try {
    const actor = await requireUser();
    if (actor.role !== "CLINIC_ADMIN") {
      throw new AppError("Only clinic administrators can view update status.", "FORBIDDEN", 403);
    }

    return NextResponse.json(getCurrentUpdateStatus());
  } catch (error) {
    return errorResponse(error);
  }
}
