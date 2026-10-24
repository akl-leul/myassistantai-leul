import { NextResponse } from "next/server";
import { getAuditLogs } from "@/lib/db/repository";

export async function GET() {
  try {
    const logs = await getAuditLogs(60);
    return NextResponse.json({ ok: true, data: logs });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
