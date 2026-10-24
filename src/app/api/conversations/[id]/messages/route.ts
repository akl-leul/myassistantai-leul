import { NextRequest, NextResponse } from "next/server";
import {
  getConversationById,
  getMessages,
  getProfile,
  getContactById,
  createOutgoingMessage,
} from "@/lib/db/repository";
import { sendMessage } from "@/lib/telegram/client";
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

    // Deliver via Telegram
    const tgRes = await sendMessage(conversation.telegram_chat_id, body);

    const sentMsg = await createOutgoingMessage({
      ownerId: profile.id,
      conversationId: conversation.id,
      telegramMessageId: String(tgRes.message_id),
      body,
      senderType: "owner",
    });

    return NextResponse.json({
      ok: true,
      data: {
        id: sentMsg.id,
        telegram_message_id: tgRes.message_id,
        body,
        sent_at: sentMsg.sent_at || new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: errorMessage }, { status: 500 });
  }
}
