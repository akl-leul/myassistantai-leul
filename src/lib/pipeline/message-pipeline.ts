import {
  createIncomingMessage,
  createAuditLog,
  updateContact,
  getAssistantSettings,
  getContactByTelegramUser,
  getContactByTelegramUsername,
  getOrCreateConversation,
  getProfile,
  getRecentConversationHistory,
  isTelegramUpdateProcessed,
} from "../db/repository";
import { getDbClient } from "../db/client";
import crypto from "crypto";
import {
  answerCallbackQuery,
  editMessageText,
  sendMessage,
} from "../telegram/client";
import { TelegramUpdate } from "../telegram/types";
import { generateReply } from "../ai/provider";
import { detectLanguage } from "../ai/detect-language";
import { approveAndSendDraft, regenerateDraft, rejectDraftById } from "./approval-service";

export async function processIncomingTelegramUpdate(update: TelegramUpdate): Promise<{
  handled: boolean;
  type?: string;
  detail?: string;
}> {
  // 1. Handle Inline Callback Queries from Owner (Approving/Rejecting via Telegram itself!)
  if (update.callback_query) {
    const cb = update.callback_query;
    const data = cb.data || "";
    const [action, draftId] = data.split(":");

    if (!draftId) {
      await answerCallbackQuery(cb.id, "Invalid action request");
      return { handled: false, detail: "Missing draft ID in callback query" };
    }

    if (action === "approve") {
      const res = await approveAndSendDraft(draftId, "telegram_owner");
      if (res.success) {
        await answerCallbackQuery(cb.id, "✅ Draft approved & sent to contact!", true);
        if (cb.message) {
          await editMessageText(
            cb.message.chat.id,
            cb.message.message_id,
            `${cb.message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n✅ *APPROVED & SENT VIA TELEGRAM* at ${new Date().toLocaleTimeString()}`,
            { parse_mode: "Markdown" }
          );
        }
        return { handled: true, type: "callback_approved", detail: draftId };
      } else {
        await answerCallbackQuery(cb.id, `❌ Error: ${res.error}`, true);
        return { handled: false, type: "callback_error", detail: res.error };
      }
    }

    if (action === "reject") {
      await rejectDraftById(draftId);
      await answerCallbackQuery(cb.id, "❌ Draft rejected.", false);
      if (cb.message) {
        await editMessageText(
          cb.message.chat.id,
          cb.message.message_id,
          `${cb.message.text}\n\n━━━━━━━━━━━━━━━━━━━━\n❌ *REJECTED BY OWNER*`,
          { parse_mode: "Markdown" }
        );
      }
      return { handled: true, type: "callback_rejected", detail: draftId };
    }

    if (action === "regen") {
      const regenRes = await regenerateDraft(draftId);
      if (regenRes.success && regenRes.message) {
        await answerCallbackQuery(cb.id, "🔄 New draft generated!", false);
        if (cb.message) {
          await editMessageText(
            cb.message.chat.id,
            cb.message.message_id,
            `${cb.message.text}\n\n🔄 *Regenerated Draft:* \n"${regenRes.message.body}"`,
            { parse_mode: "Markdown" }
          );
        }
        return { handled: true, type: "callback_regenerated", detail: draftId };
      } else {
        await answerCallbackQuery(cb.id, "Failed to regenerate", true);
        return { handled: false, detail: "Regeneration error" };
      }
    }

    await answerCallbackQuery(cb.id, "Unknown command");
    return { handled: false, detail: "Unknown callback action" };
  }

  // 2. Handle Telegram Business Connection Updates
  if (update.business_connection) {
    const conn = update.business_connection;
    await createAuditLog({
      actor_type: "telegram",
      action: "business_connection_updated",
      target_type: "telegram_business",
      target_id: conn.id,
      metadata: JSON.stringify({
        can_reply: conn.can_reply,
        is_enabled: conn.is_enabled,
        user_id: conn.user.id,
      }),
    });
    return {
      handled: true,
      type: "business_connection",
      detail: `Telegram Business connection ${conn.id} is ${conn.is_enabled ? "enabled" : "disabled"}`,
    };
  }

  // 3. Handle Incoming Messages (Telegram Business personal messages or standard messages)
  const msg = update.business_message || update.message;
  if (!msg || !msg.text) {
    return { handled: false, detail: "No text message in update" };
  }

  // Deduplication check
  if (update.update_id) {
    const isDup = await isTelegramUpdateProcessed(update.update_id);
    if (isDup) {
      return { handled: true, detail: "Duplicate update skipped" };
    }
  }

  const senderUser = msg.from;
  if (!senderUser || senderUser.is_bot) {
    return { handled: false, detail: "Ignored bot or system sender" };
  }

  const senderId = String(senderUser.id);
  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const profile = await getProfile();
  const businessConnectionId = msg.business_connection_id;

  // Never reply to messages sent by yourself (the account owner)
  const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;
  if (ownerChatId && (senderId === ownerChatId || senderId === "6335370752")) {
    return { handled: true, detail: "Ignored message sent by the account owner" };
  }

  // 4. Resolve Sender Identity
  let contact = await getContactByTelegramUser(senderId);
  if (!contact && senderUser.username) {
    contact = await getContactByTelegramUsername(senderUser.username);
  }

  // CRITICAL REQUIREMENT:
  // Only auto-reply to specific active usernames you added and made active in the dashboard.
  // All other personal chats remain untouched for you to answer manually.
  if (!contact || contact.contact_status !== "active" || contact.auto_reply_enabled === 0) {
    return {
      handled: true,
      detail: `Sender @${senderUser.username || senderId} is not an active auto-reply contact. Chat left untouched.`,
    };
  }

  // If found by username, bind Telegram numeric user ID and chat ID automatically
  if (!contact.telegram_user_id || contact.telegram_user_id !== senderId) {
    await updateContact(contact.id, {
      telegram_user_id: senderId,
      telegram_chat_id: chatId,
      identity_verified: 1,
    });
    contact = (await getContactByTelegramUser(senderId)) || contact;
  }

  // 5. Get or Create Conversation record in dashboard
  const conversation = await getOrCreateConversation(profile.id, contact.id, chatId);

  // 6. Detect language and persist incoming message
  const langDetection = detectLanguage(text);
  await createIncomingMessage({
    ownerId: profile.id,
    conversationId: conversation.id,
    telegramMessageId: String(msg.message_id),
    telegramUpdateId: String(update.update_id),
    body: text,
    detectedLanguage: langDetection.detectedLanguage,
  });

  // 7. Check Global Assistant Settings (Emergency Pause / Master Disabled)
  const settings = await getAssistantSettings();
  if (settings.is_enabled === 0 || settings.emergency_paused === 1) {
    return {
      handled: true,
      detail: "Message persisted, but assistant is disabled or emergency paused.",
    };
  }

  // 8. Generate Proposed AI Reply (Amharic Ethiopic, Latin transliteration, English, or Mixed)
  const history = await getRecentConversationHistory(conversation.id);
  let personalityConfig = undefined;
  try {
    personalityConfig = JSON.parse(settings.personality_config);
  } catch {
    // fallback
  }

  let aiReply;
  try {
    aiReply = await generateReply({
      incomingMessage: text,
      conversationHistory: history,
      contactName: contact.display_name,
      contactRelationship: contact.relationship_description,
      languagePreference: contact.language_preference || settings.default_language,
      personalityConfig,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error("AI Generation failed:", errorMsg);
    return {
      handled: false,
      detail: `AI Generation failed: ${errorMsg}`,
    };
  }

  // 9. Deliver directly in the personal chat via Telegram Business connection or bot API
  let sentTgMsgId = "";
  try {
    const tgSendRes = await sendMessage(chatId, aiReply.draftText, {
      business_connection_id: businessConnectionId,
    });
    sentTgMsgId = String(tgSendRes.message_id);
  } catch (sendErr: unknown) {
    console.error("Auto-reply delivery error:", sendErr);
  }

  // 10. Persist outgoing message in DB as sent
  const db = getDbClient();
  const msgId = `msg_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO messages (
      id, owner_id, conversation_id, telegram_message_id, direction, sender_type,
      body, detected_language, status, ai_generated, draft_version, approval_status,
      approved_by, approved_at, sent_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'outgoing', 'ai', ?, ?, 'sent', 1, 1, 'approved', 'ai_autonomous', ?, ?, ?, ?);`,
    args: [
      msgId,
      profile.id,
      conversation.id,
      sentTgMsgId || null,
      aiReply.draftText,
      aiReply.detectedLanguage,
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

  await createAuditLog({
    actor_type: "ai",
    action: "autonomous_reply_sent",
    target_type: "messages",
    target_id: msgId,
    metadata: JSON.stringify({
      contact: contact.display_name,
      telegram_username: contact.telegram_username,
      business_connection_id: businessConnectionId || null,
      telegram_message_id: sentTgMsgId,
      language: aiReply.detectedLanguage,
    }),
  });

  // Silent execution - no notification to owner, as requested.
  return {
    handled: true,
    type: "auto_replied",
    detail: `Auto-replied to @${contact.telegram_username || contact.display_name} in ${aiReply.detectedLanguage}`,
  };
}
