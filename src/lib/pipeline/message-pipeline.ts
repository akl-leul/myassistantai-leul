import {
  createAiDraft,
  createContact,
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
  verifyAndConsumeRegistrationToken,
} from "../db/repository";
import { getDbClient } from "../db/client";
import crypto from "crypto";
import {
  answerCallbackQuery,
  editMessageText,
  sendMessage,
  sendApprovalNotificationToOwner,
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

  // 2. Handle Incoming Telegram Messages
  const msg = update.message;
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

  // 3. Handle /start command (registration token verification)
  if (text.startsWith("/start")) {
    const parts = text.split(/\s+/);
    const token = parts[1]?.trim();

    if (token) {
      const verifiedContact = await verifyAndConsumeRegistrationToken(
        token,
        senderId,
        chatId,
        senderUser.username
      );

      if (verifiedContact) {
        await sendMessage(
          chatId,
          `Selam ${verifiedContact.display_name}! 👋\n\nYour contact connection has been successfully verified with ${profile.display_name}. You can now send messages here anytime!`
        );
        return { handled: true, type: "contact_registered", detail: verifiedContact.id };
      } else {
        await sendMessage(
          chatId,
          "⚠️ This registration link is invalid or has expired. Please request a new link from the owner."
        );
        return { handled: false, detail: "Invalid registration token" };
      }
    } else {
      // Plain /start without token
      const existing = await getContactByTelegramUser(senderId);
      if (existing && existing.identity_verified === 1) {
        await sendMessage(
          chatId,
          `Selam ${existing.display_name}! 👋 Welcome back. I'm ${profile.display_name}'s personal AI representative. What's on your mind?`
        );
        return { handled: true, detail: "Existing contact /start acknowledged" };
      } else {
        // Register as pending unknown contact for owner review
        const displayName = senderUser.first_name + (senderUser.last_name ? ` ${senderUser.last_name}` : "");
        await createContact({
          display_name: displayName,
          telegram_username: senderUser.username,
          telegram_user_id: senderId,
          telegram_chat_id: chatId,
          registration_status: "pending",
          identity_verified: false,
          contact_status: "disabled",
        });

        await sendMessage(
          chatId,
          `Selam! I am ${profile.display_name}'s personal AI assistant.\n\nYour contact request has been received and queued for ${profile.display_name}'s review. You will receive replies once approved!`
        );
        return { handled: true, detail: "New contact queued for owner review" };
      }
    }
  }

  // 4. Resolve Sender Identity
  let contact = await getContactByTelegramUser(senderId);
  if (!contact && senderUser.username) {
    contact = await getContactByTelegramUsername(senderUser.username);
  }

  // If found by username, bind Telegram user ID and chat ID automatically
  if (contact && (!contact.telegram_user_id || contact.telegram_user_id !== senderId)) {
    await updateContact(contact.id, {
      telegram_user_id: senderId,
      telegram_chat_id: chatId,
      identity_verified: 1,
    });
    contact = (await getContactByTelegramUser(senderId)) || contact;
  }

  // If contact is not yet registered, auto-register as active in autonomous mode
  const settings = await getAssistantSettings();
  if (!contact) {
    const displayName = senderUser.first_name + (senderUser.last_name ? ` ${senderUser.last_name}` : "");
    contact = await createContact({
      display_name: displayName,
      telegram_username: senderUser.username,
      telegram_user_id: senderId,
      telegram_chat_id: chatId,
      registration_status: "verified",
      identity_verified: true,
      contact_status: "active",
      auto_reply_enabled: 1,
    });
  }

  // If contact has been explicitly disabled or muted, do not send
  if (contact.contact_status !== "active") {
    return {
      handled: true,
      detail: `Contact ${contact.display_name} is ${contact.contact_status}. Automatic replies bypassed.`,
    };
  }

  // 5. Get or Create Conversation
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
  if (settings.is_enabled === 0 || settings.emergency_paused === 1) {
    return {
      handled: true,
      detail: "Message persisted, but assistant is disabled or emergency paused.",
    };
  }

  // 8. Generate Proposed AI Reply
  const history = await getRecentConversationHistory(conversation.id);
  let personalityConfig = undefined;
  try {
    personalityConfig = JSON.parse(settings.personality_config);
  } catch {
    // fallback
  }

  const aiReply = await generateReply({
    incomingMessage: text,
    conversationHistory: history,
    contactName: contact.display_name,
    contactRelationship: contact.relationship_description,
    languagePreference: contact.language_preference || settings.default_language,
    personalityConfig,
  });

  // Check if Automatic Reply is Active
  const isAutoReply =
    settings.operating_mode === "autonomous" ||
    (contact.auto_reply_enabled === 1 && contact.contact_status === "active");

  if (isAutoReply) {
    // 9. AUTOMATIC MODE: Deliver directly to contact on Telegram!
    let sentTgMsgId = "";
    try {
      const tgSendRes = await sendMessage(chatId, aiReply.draftText);
      sentTgMsgId = String(tgSendRes.message_id);
    } catch (sendErr: unknown) {
      console.error("Auto-reply delivery error:", sendErr);
    }

    // Persist as sent message in DB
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
        telegram_message_id: sentTgMsgId,
        language: aiReply.detectedLanguage,
      }),
    });

    // Notify owner on Telegram in real time so Leul sees what was replied automatically!
    const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;
    if (ownerChatId) {
      const contactLabel = contact.telegram_username ? `@${contact.telegram_username}` : contact.display_name;
      const alertText = `⚡ *Auto-Replied to ${contactLabel}*
🌐 *Language:* ${aiReply.detectedLanguage}

📩 *Their Message:*
"${text}"

🤖 *Sent Response:*
"${aiReply.draftText}"`;

      sendMessage(ownerChatId, alertText, { parse_mode: "Markdown" }).catch(() => {});
    }

    return {
      handled: true,
      type: "auto_replied",
      detail: `Auto-replied to ${contact.display_name} in ${aiReply.detectedLanguage}`,
    };
  }

  // Fallback: If operating_mode is manual approval_required
  const draft = await createAiDraft({
    ownerId: profile.id,
    conversationId: conversation.id,
    body: aiReply.draftText,
    detectedLanguage: aiReply.detectedLanguage,
  });

  await sendApprovalNotificationToOwner({
    draftId: draft.id,
    contactName: contact.display_name,
    contactUsername: contact.telegram_username,
    incomingText: text,
    draftText: aiReply.draftText,
    detectedLang: aiReply.detectedLanguage,
  });

  return {
    handled: true,
    type: "draft_generated",
    detail: `Draft ${draft.id} generated in ${aiReply.detectedLanguage} and awaiting owner approval`,
  };
}
