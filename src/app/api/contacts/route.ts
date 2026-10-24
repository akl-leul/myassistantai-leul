import { NextRequest, NextResponse } from "next/server";
import { createContact, getContacts } from "@/lib/db/repository";
import { z } from "zod";

const createContactSchema = z.object({
  display_name: z.string().min(1, "Display name is required"),
  telegram_username: z.string().optional(),
  telegram_user_id: z.string().optional(),
  telegram_chat_id: z.string().optional(),
  language_preference: z.enum(["auto", "amharic_ethiopic", "amharic_latin", "english", "mixed"]).optional(),
  relationship_description: z.string().optional(),
  communication_preferences: z.string().optional(),
  notes: z.string().optional(),
  contact_status: z.enum(["active", "muted", "disabled", "blocked"]).optional(),
  auto_reply_enabled: z.number().min(0).max(1).optional(),
});

export async function GET() {
  try {
    const contacts = await getContacts();
    return NextResponse.json({ ok: true, data: contacts });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const validated = createContactSchema.parse(json);

    const contact = await createContact({
      ...validated,
      registration_status: validated.telegram_user_id ? "verified" : "pending",
      identity_verified: Boolean(validated.telegram_user_id),
      contact_status: validated.contact_status || "active",
    });

    return NextResponse.json({ ok: true, data: contact });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 400 });
  }
}
