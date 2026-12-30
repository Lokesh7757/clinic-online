import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { listClinicUsersWithRoles } from "@/modules/settings/sql-service";

export async function GET() {
  try {
    await requirePermission("users.manage");
    const users = await listClinicUsersWithRoles();
    return NextResponse.json({ users });
  } catch (error) {
    return errorResponse(error);
  }
}
