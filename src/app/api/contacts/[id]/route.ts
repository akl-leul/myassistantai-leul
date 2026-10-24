import { NextRequest, NextResponse } from "next/server";
import { deleteContact, getContactById, updateContact } from "@/lib/db/repository";
import { z } from "zod";

const updateContactSchema = z.object({
  display_name: z.string().optional(),
  telegram_username: z.string().optional(),
  telegram_user_id: z.string().optional(),
  telegram_chat_id: z.string().optional(),
  registration_status: z.enum(["pending", "verified", "rejected"]).optional(),
  identity_verified: z.number().optional(),
  contact_status: z.enum(["active", "muted", "disabled", "blocked"]).optional(),
  auto_reply_enabled: z.number().min(0).max(1).optional(),
  language_preference: z.enum(["auto", "amharic_ethiopic", "amharic_latin", "english", "mixed"]).optional(),
  relationship_description: z.string().optional(),
  communication_preferences: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const contact = await getContactById(id);
    if (!contact) {
      return NextResponse.json({ ok: false, error: "Contact not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, data: contact });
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
    const validated = updateContactSchema.parse(json);

    const updated = await updateContact(id, validated);
    return NextResponse.json({ ok: true, data: updated });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 400 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteContact(id);
    return NextResponse.json({ ok: true, message: "Contact deleted" });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
