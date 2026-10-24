import { NextResponse } from "next/server";
import { getMe, getWebhookInfo } from "@/lib/telegram/client";
import { getTelegramIntegration, getDashboardStats } from "@/lib/db/repository";

export async function GET() {
  try {
    const integration = await getTelegramIntegration();
    const stats = await getDashboardStats();

    let botUser = null;
    let webhookInfo = null;
    let liveStatus = "ok";
    let liveError = null;

    try {
      botUser = await getMe();
      webhookInfo = await getWebhookInfo();
    } catch (err: unknown) {
      liveStatus = "error";
      liveError = err instanceof Error ? err.message : String(err);
    }

    return NextResponse.json({
      ok: true,
      data: {
        integration,
        stats,
        live: {
          status: liveStatus,
          error: liveError,
          botUser,
          webhookInfo,
        },
      },
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
