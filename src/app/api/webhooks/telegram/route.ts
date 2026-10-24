import { NextRequest, NextResponse } from "next/server";
import { verifyTelegramWebhookSecret } from "@/lib/telegram/webhook";
import { processIncomingTelegramUpdate } from "@/lib/pipeline/message-pipeline";
import { TelegramUpdate } from "@/lib/telegram/types";

export async function POST(req: NextRequest) {
  try {
    const secretHeader = req.headers.get("x-telegram-bot-api-secret-token");

    // Verify webhook secret
    if (!verifyTelegramWebhookSecret(secretHeader)) {
      console.warn("Invalid Telegram webhook secret header");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const update: TelegramUpdate = await req.json();

    if (!update || typeof update.update_id !== "number") {
      return NextResponse.json({ error: "Bad update payload" }, { status: 400 });
    }

    // Process update
    const result = await processIncomingTelegramUpdate(update);

    return NextResponse.json({ ok: true, result });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error("Webhook processing error:", errorMessage);
    // Always return 200 to Telegram so it doesn't repeatedly retry malformed payloads
    return NextResponse.json({ ok: true, error: errorMessage });
  }
}
