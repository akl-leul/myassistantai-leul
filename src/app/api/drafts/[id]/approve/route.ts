import { NextRequest, NextResponse } from "next/server";
import { approveAndSendDraft } from "@/lib/pipeline/approval-service";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await approveAndSendDraft(id, "owner_dashboard");

    if (!result.success) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      data: result.message,
      message: "Draft approved and sent successfully via Telegram",
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
