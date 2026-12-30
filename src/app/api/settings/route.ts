import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, errorResponse } from "@/lib/errors";
import { requirePermission, requireUser } from "@/lib/require-user";
import {
  getClinicSettings,
  SETTINGS_SECTIONS,
  updateClinicSettings,
  type SettingsSection,
} from "@/modules/settings/sql-service";

export async function GET() {
  try {
    await requireUser();
    const settings = await getClinicSettings();
    return NextResponse.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await requirePermission("settings.manage");
    const body = (await request.json()) as { section?: string; values?: unknown };
    if (!body?.section || !SETTINGS_SECTIONS.includes(body.section as SettingsSection)) {
      throw new AppError("Invalid settings section.", "INVALID_SETTINGS_SECTION", 400);
    }
    const settings = await updateClinicSettings(
      body.section as SettingsSection,
      body.values,
      user.id,
    );
    return NextResponse.json({ settings });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.issues[0]?.message ?? "Invalid settings values.",
          },
        },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
