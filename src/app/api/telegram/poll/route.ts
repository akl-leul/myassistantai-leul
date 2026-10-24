import { NextResponse } from "next/server";
import { pollTelegramUpdates } from "@/lib/telegram/poller";

export async function POST() {
  try {
    const result = await pollTelegramUpdates();
    return NextResponse.json({ ok: true, data: result });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
