import { NextRequest, NextResponse } from "next/server";
import { setWebhook } from "@/lib/telegram/client";
import { updateTelegramIntegration } from "@/lib/db/repository";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    let webhookUrl = body.url;

    if (!webhookUrl) {
      const baseAppUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      webhookUrl = `${baseAppUrl}/api/webhooks/telegram`;
    }

    if (!webhookUrl.startsWith("https://")) {
      return NextResponse.json(
        { ok: false, error: "Telegram requires an HTTPS URL for webhooks. For local testing, use the Poll feature." },
        { status: 400 }
      );
    }

    const secret = process.env.TELEGRAM_WEBHOOK_SECRET || "repr-telegram-secret";
    await setWebhook(webhookUrl, secret);

    await updateTelegramIntegration({
      webhook_status: "configured",
      last_verified_at: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: `Webhook successfully registered to ${webhookUrl}`,
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
