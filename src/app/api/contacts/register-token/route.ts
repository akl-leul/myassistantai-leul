import { NextRequest, NextResponse } from "next/server";
import { createContactRegistrationToken, getContactById } from "@/lib/db/repository";
import { z } from "zod";

const schema = z.object({
  contact_id: z.string().min(1, "contact_id is required"),
});

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const { contact_id } = schema.parse(json);

    const contact = await getContactById(contact_id);
    if (!contact) {
      return NextResponse.json({ ok: false, error: "Contact not found" }, { status: 404 });
    }

    const tokenData = await createContactRegistrationToken(contact_id);

    return NextResponse.json({
      ok: true,
      data: tokenData,
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 400 });
  }
}
