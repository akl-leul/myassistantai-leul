import { NextRequest, NextResponse } from "next/server";
import { generateReply } from "@/lib/ai/provider";
import { getAssistantSettings } from "@/lib/db/repository";
import { z } from "zod";

const testSchema = z.object({
  message: z.string().min(1, "Message is required"),
  contact_name: z.string().optional(),
  language_preference: z.enum(["auto", "amharic_ethiopic", "amharic_latin", "english", "mixed"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const { message, contact_name, language_preference } = testSchema.parse(json);

    const settings = await getAssistantSettings();

    let personalityConfig = undefined;
    try {
      personalityConfig = JSON.parse(settings.personality_config);
    } catch {
      // fallback
    }

    const result = await generateReply({
      incomingMessage: message,
      conversationHistory: [],
      contactName: contact_name || "Test Contact",
      contactRelationship: "Friend",
      languagePreference: language_preference || "auto",
      personalityConfig,
    });

    return NextResponse.json({
      ok: true,
      data: result,
      note: "This was a test simulation. No Telegram message was sent.",
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 400 });
  }
}
