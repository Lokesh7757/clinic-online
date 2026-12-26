import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getPhase2Deps } from "@/server/phase2-container";
import { addStockBatchService } from "@/server/services/phase2-services";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser();
    const sp = request.nextUrl.searchParams;
    const expiryFilter = (sp.get("expiryFilter") ?? "all") as "all" | "expired" | "near_expiry" | "low_stock";
    const batches = await getPhase2Deps().inventoryRepo.listBatches(actor.clinicId, {
      medicineId: sp.get("medicineId") ?? undefined,
      q: sp.get("q") ?? undefined,
      expiryFilter,
    });
    return Response.json({ batches });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireUser();
    const body = await request.json();
    const batch = await addStockBatchService(getPhase2Deps(), actor, body);
    return Response.json({ batch }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
