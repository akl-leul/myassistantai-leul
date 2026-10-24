import { NextResponse } from "next/server";
import { getConversations } from "@/lib/db/repository";

export async function GET() {
  try {
    const conversations = await getConversations();
    return NextResponse.json({ ok: true, data: conversations });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
