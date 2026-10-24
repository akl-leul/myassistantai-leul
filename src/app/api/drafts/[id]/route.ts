import { NextRequest, NextResponse } from "next/server";
import { updateDraftContent, getDraftById } from "@/lib/db/repository";
import { z } from "zod";

const editSchema = z.object({
  body: z.string().min(1, "Draft body cannot be empty"),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const draft = await getDraftById(id);
    if (!draft) {
      return NextResponse.json({ ok: false, error: "Draft not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, data: draft });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const json = await req.json();
    const { body } = editSchema.parse(json);

    const updated = await updateDraftContent(id, body);

    return NextResponse.json({
      ok: true,
      data: updated,
      message: "Draft updated. Prior approval invalidated; new version requires approval.",
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 400 });
  }
}
