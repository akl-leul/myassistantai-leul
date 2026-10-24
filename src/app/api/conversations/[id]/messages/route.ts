import { NextRequest, NextResponse } from "next/server";
import {
  getConversationById,
  getMessages,
  getProfile,
  getContactById,
} from "@/lib/db/repository";
import { sendMessage } from "@/lib/telegram/client";
import { getDbClient } from "@/lib/db/client";
import crypto from "crypto";
import { z } from "zod";

const postMessageSchema = z.object({
  body: z.string().min(1, "Message text cannot be empty"),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const conversation = await getConversationById(id);
    if (!conversation) {
      return NextResponse.json({ ok: false, error: "Conversation not found" }, { status: 404 });
    }

    const messages = await getMessages(id);
    return NextResponse.json({
      ok: true,
      data: {
        conversation,
        messages,
      },
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const json = await req.json();
    const { body } = postMessageSchema.parse(json);

    const conversation = await getConversationById(id);
    if (!conversation) {
      return NextResponse.json({ ok: false, error: "Conversation not found" }, { status: 404 });
    }

    const contact = await getContactById(conversation.contact_id);
    if (!contact || contact.contact_status !== "active") {
      return NextResponse.json({ ok: false, error: "Contact is not active" }, { status: 400 });
    }

    const profile = await getProfile();
    const messageId = `msg_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    // Deliver via Telegram
    const tgRes = await sendMessage(conversation.telegram_chat_id, body);

    const db = getDbClient();
    await db.execute({
      sql: `INSERT INTO messages (
        id, owner_id, conversation_id, telegram_message_id, direction,
        sender_type, body, status, ai_generated, draft_version,
        approval_status, approved_by, approved_at, sent_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'outgoing', 'owner', ?, 'sent', 0, 1, 'approved', 'owner', ?, ?, ?, ?);`,
      args: [
        messageId,
        profile.id,
        conversation.id,
        String(tgRes.message_id),
        body,
        now,
        now,
        now,
        now,
      ],
    });

    await db.execute({
      sql: `UPDATE conversations SET last_message_at = ?, updated_at = ? WHERE id = ?;`,
      args: [now, now, conversation.id],
    });

    return NextResponse.json({
      ok: true,
      data: {
        id: messageId,
        telegram_message_id: tgRes.message_id,
        body,
        sent_at: now,
      },
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
