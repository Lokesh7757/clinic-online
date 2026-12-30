import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import { setUserActiveStatus } from "@/modules/settings/sql-service";

const statusSchema = z.object({
  active: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const actor = await requirePermission("users.manage");
    const { userId } = await context.params;
    const body = statusSchema.parse(await request.json());
    const result = await setUserActiveStatus(userId, body.active, actor.id);
    return NextResponse.json({ user: result });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Provide a valid active boolean." } },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
