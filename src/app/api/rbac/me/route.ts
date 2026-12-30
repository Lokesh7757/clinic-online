import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name ?? null,
        email: user.email ?? null,
        active: user.active,
        roles: user.roles,
        permissions: user.permissions,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
