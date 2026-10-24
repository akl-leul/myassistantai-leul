import { NextResponse } from "next/server";
import { getPendingApprovalDrafts } from "@/lib/db/repository";

export async function GET() {
  try {
    const drafts = await getPendingApprovalDrafts();
    return NextResponse.json({ ok: true, data: drafts });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
