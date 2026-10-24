import { NextRequest, NextResponse } from "next/server";
import { getAssistantSettings, getProfile, updateAssistantSettings } from "@/lib/db/repository";
import { z } from "zod";

const settingsPatchSchema = z.object({
  is_enabled: z.number().min(0).max(1).optional(),
  emergency_paused: z.number().min(0).max(1).optional(),
  operating_mode: z.enum(["approval_required", "autonomous"]).optional(),
  default_language: z.enum(["auto", "amharic_ethiopic", "amharic_latin", "english", "mixed"]).optional(),
  personality_config: z.string().optional(),
  reply_rules: z.string().optional(),
  quiet_hours: z.string().optional(),
});

export async function GET() {
  try {
    const profile = await getProfile();
    const settings = await getAssistantSettings();

    return NextResponse.json({
      ok: true,
      data: {
        profile,
        settings: {
          ...settings,
          personality_config: JSON.parse(settings.personality_config || "{}"),
          reply_rules: JSON.parse(settings.reply_rules || "{}"),
          quiet_hours: JSON.parse(settings.quiet_hours || "{}"),
        },
      },
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const json = await req.json();
    const validated = settingsPatchSchema.parse(json);

    const updated = await updateAssistantSettings(validated);

    return NextResponse.json({
      ok: true,
      data: updated,
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 400 });
  }
}
