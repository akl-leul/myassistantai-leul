import { getDbClient, initDb } from "./client";
import {
  supabaseGetProfile,
  supabaseGetAssistantSettings,
  supabaseUpdateAssistantSettings,
  supabaseGetTelegramIntegration,
  supabaseUpdateTelegramIntegration,
  supabaseGetContacts,
  supabaseGetContactById,
  supabaseGetContactByTelegramUsername,
  supabaseGetContactByTelegramUser,
  supabaseCreateContact,
  supabaseUpdateContact,
  supabaseDeleteContact,
  supabaseGetOrCreateConversation,
  supabaseGetRecentConversationHistory,
  supabaseCreateIncomingMessage,
  supabaseCreateAuditLog,
  supabaseGetConversations,
  supabaseGetConversationById,
  supabaseGetMessages,
  supabaseGetDraftById,
  supabaseGetPendingApprovalDrafts,
  supabaseCreateAiDraft,
  supabaseUpdateDraftContent,
  supabaseApproveDraft,
  supabaseMarkDraftSent,
  supabaseMarkDraftFailed,
  supabaseRejectDraft,
  supabaseGetAuditLogs,
  supabaseGetDashboardStats,
  supabaseCreateOutgoingMessage,
} from "./supabase-repository";
import type {
  AssistantSettings,
  Contact,
  Conversation,
  Message,
  Profile,
  TelegramIntegration,
  AuditLog,
} from "./types";
import crypto from "crypto";

export async function getProfile(): Promise<Profile> {
  const sb = await supabaseGetProfile();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute("SELECT * FROM profiles LIMIT 1;");
  if (res.rows.length === 0) {
    throw new Error("No owner profile found");
  }
  return res.rows[0] as unknown as Profile;
}

export async function getAssistantSettings(): Promise<AssistantSettings> {
  const sb = await supabaseGetAssistantSettings();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute("SELECT * FROM assistant_settings LIMIT 1;");
  if (res.rows.length === 0) {
    throw new Error("No assistant settings found");
  }
  return res.rows[0] as unknown as AssistantSettings;
}

export async function updateAssistantSettings(updates: Partial<AssistantSettings>): Promise<AssistantSettings> {
  const sb = await supabaseUpdateAssistantSettings(updates);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const current = await getAssistantSettings();

  const isEnabled = updates.is_enabled !== undefined ? updates.is_enabled : current.is_enabled;
  const emergencyPaused = updates.emergency_paused !== undefined ? updates.emergency_paused : current.emergency_paused;
  const operatingMode = updates.operating_mode !== undefined ? updates.operating_mode : current.operating_mode;
  const personalityConfig = updates.personality_config !== undefined ? updates.personality_config : current.personality_config;
  const defaultLanguage = updates.default_language !== undefined ? updates.default_language : current.default_language;
  const replyRules = updates.reply_rules !== undefined ? updates.reply_rules : current.reply_rules;
  const quietHours = updates.quiet_hours !== undefined ? updates.quiet_hours : current.quiet_hours;
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE assistant_settings
          SET is_enabled = ?, emergency_paused = ?, operating_mode = ?, personality_config = ?,
              default_language = ?, reply_rules = ?, quiet_hours = ?, updated_at = ?
          WHERE id = ?;`,
    args: [
      isEnabled,
      emergencyPaused,
      operatingMode,
      personalityConfig,
      defaultLanguage,
      replyRules,
      quietHours,
      now,
      current.id,
    ],
  });

  await createAuditLog({
    actor_type: "owner",
    action: "updated_assistant_settings",
    target_type: "assistant_settings",
    target_id: current.id,
    metadata: JSON.stringify({ isEnabled, emergencyPaused, operatingMode, defaultLanguage }),
  });

  return getAssistantSettings();
}

export async function setEmergencyPause(paused: boolean): Promise<AssistantSettings> {
  return updateAssistantSettings({ emergency_paused: paused ? 1 : 0 });
}

export async function setAssistantEnabled(enabled: boolean): Promise<AssistantSettings> {
  return updateAssistantSettings({ is_enabled: enabled ? 1 : 0 });
}

export async function getTelegramIntegration(): Promise<TelegramIntegration> {
  const sb = await supabaseGetTelegramIntegration();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute("SELECT * FROM telegram_integrations LIMIT 1;");
  if (res.rows.length === 0) {
    throw new Error("No telegram integration configured");
  }
  return res.rows[0] as unknown as TelegramIntegration;
}

export async function updateTelegramIntegration(
  updates: Partial<TelegramIntegration>
): Promise<TelegramIntegration> {
  const sb = await supabaseUpdateTelegramIntegration(updates);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const current = await getTelegramIntegration();

  const botUsername = updates.bot_username || current.bot_username;
  const telegramBotUserId = updates.telegram_bot_user_id || current.telegram_bot_user_id;
  const connectionStatus = updates.connection_status || current.connection_status;
  const webhookStatus = updates.webhook_status || current.webhook_status;
  const lastVerifiedAt = updates.last_verified_at || current.last_verified_at;
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE telegram_integrations
          SET bot_username = ?, telegram_bot_user_id = ?, connection_status = ?,
              webhook_status = ?, last_verified_at = ?, updated_at = ?
          WHERE id = ?;`,
    args: [botUsername, telegramBotUserId, connectionStatus, webhookStatus, lastVerifiedAt, now, current.id],
  });

  return getTelegramIntegration();
}

// Contacts
export async function getContacts(): Promise<Contact[]> {
  const sb = await supabaseGetContacts();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute("SELECT * FROM contacts ORDER BY updated_at DESC;");
  return res.rows as unknown as Contact[];
}

export async function getContactById(id: string): Promise<Contact | null> {
  const sb = await supabaseGetContactById(id);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM contacts WHERE id = ?;",
    args: [id],
  });
  if (res.rows.length === 0) return null;
  return res.rows[0] as unknown as Contact;
}

export async function getContactByTelegramUser(telegramUserId: string): Promise<Contact | null> {
  const sb = await supabaseGetContactByTelegramUser(telegramUserId);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM contacts WHERE telegram_user_id = ?;",
    args: [telegramUserId],
  });
  if (res.rows.length === 0) return null;
  return res.rows[0] as unknown as Contact;
}

export async function getContactByTelegramUsername(username: string): Promise<Contact | null> {
  const sb = await supabaseGetContactByTelegramUsername(username);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const clean = username.replace(/^@/, "").toLowerCase();
  const res = await db.execute({
    sql: "SELECT * FROM contacts WHERE LOWER(telegram_username) = ?;",
    args: [clean],
  });
  if (res.rows.length === 0) return null;
  return res.rows[0] as unknown as Contact;
}

export async function createContact(data: {
  display_name: string;
  telegram_username?: string;
  telegram_user_id?: string;
  telegram_chat_id?: string;
  registration_status?: 'pending' | 'verified' | 'rejected';
  identity_verified?: boolean;
  contact_status?: 'active' | 'muted' | 'disabled' | 'blocked';
  auto_reply_enabled?: boolean | number;
  language_preference?: 'auto' | 'amharic_ethiopic' | 'amharic_latin' | 'english' | 'mixed';
  relationship_description?: string;
  communication_preferences?: string;
  notes?: string;
}): Promise<Contact> {
  const sb = await supabaseCreateContact(data);
  if (sb) {
    await createAuditLog({
      actor_type: "owner",
      action: "created_contact",
      target_type: "contacts",
      target_id: sb.id,
      metadata: JSON.stringify({ display_name: data.display_name }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const profile = await getProfile();
  const id = `contact_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const autoReply = data.auto_reply_enabled !== undefined ? (data.auto_reply_enabled ? 1 : 0) : 1;

  await db.execute({
    sql: `INSERT INTO contacts (
      id, owner_id, display_name, telegram_username, telegram_user_id, telegram_chat_id,
      registration_status, identity_verified, contact_status, auto_reply_enabled, language_preference,
      relationship_description, communication_preferences, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    args: [
      id,
      profile.id,
      data.display_name,
      data.telegram_username ? data.telegram_username.replace(/^@/, "") : null,
      data.telegram_user_id || null,
      data.telegram_chat_id || null,
      data.registration_status || "pending",
      data.identity_verified ? 1 : 0,
      data.contact_status || "active",
      autoReply,
      data.language_preference || "auto",
      data.relationship_description || null,
      data.communication_preferences || null,
      data.notes || null,
      now,
      now,
    ],
  });

  await createAuditLog({
    actor_type: "owner",
    action: "created_contact",
    target_type: "contacts",
    target_id: id,
    metadata: JSON.stringify({ display_name: data.display_name, auto_reply_enabled: autoReply }),
  });

  return (await getContactById(id))!;
}

export async function updateContact(id: string, updates: Partial<Contact>): Promise<Contact> {
  const sb = await supabaseUpdateContact(id, updates);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const current = await getContactById(id);
  if (!current) throw new Error("Contact not found");

  const displayName = updates.display_name !== undefined ? updates.display_name : current.display_name;
  const telegramUsername = updates.telegram_username !== undefined ? (updates.telegram_username ? updates.telegram_username.replace(/^@/, "") : null) : current.telegram_username;
  const telegramUserId = updates.telegram_user_id !== undefined ? updates.telegram_user_id : current.telegram_user_id;
  const telegramChatId = updates.telegram_chat_id !== undefined ? updates.telegram_chat_id : current.telegram_chat_id;
  const registrationStatus = updates.registration_status !== undefined ? updates.registration_status : current.registration_status;
  const identityVerified = updates.identity_verified !== undefined ? updates.identity_verified : current.identity_verified;
  const contactStatus = updates.contact_status !== undefined ? updates.contact_status : current.contact_status;
  const autoReplyEnabled = updates.auto_reply_enabled !== undefined ? updates.auto_reply_enabled : (current.auto_reply_enabled ?? 1);
  const languagePreference = updates.language_preference !== undefined ? updates.language_preference : current.language_preference;
  const relationshipDescription = updates.relationship_description !== undefined ? updates.relationship_description : current.relationship_description;
  const communicationPreferences = updates.communication_preferences !== undefined ? updates.communication_preferences : current.communication_preferences;
  const notes = updates.notes !== undefined ? updates.notes : current.notes;
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE contacts
          SET display_name = ?, telegram_username = ?, telegram_user_id = ?, telegram_chat_id = ?,
              registration_status = ?, identity_verified = ?, contact_status = ?, auto_reply_enabled = ?,
              language_preference = ?, relationship_description = ?, communication_preferences = ?,
              notes = ?, updated_at = ?
          WHERE id = ?;`,
    args: [
      displayName,
      telegramUsername,
      telegramUserId,
      telegramChatId,
      registrationStatus,
      identityVerified,
      contactStatus,
      autoReplyEnabled,
      languagePreference,
      relationshipDescription,
      communicationPreferences,
      notes,
      now,
      id,
    ],
  });

  return (await getContactById(id))!;
}

export async function deleteContact(id: string): Promise<void> {
  const sb = await supabaseDeleteContact(id);
  if (sb) return;

  await initDb();
  const db = getDbClient();
  // Cancel pending jobs and drafts
  await db.execute({
    sql: `UPDATE messages SET status = 'cancelled'
          WHERE conversation_id IN (SELECT id FROM conversations WHERE contact_id = ?)
          AND status IN ('pending_approval', 'draft_ready', 'queued', 'processing');`,
    args: [id],
  });

  await db.execute({
    sql: `DELETE FROM contact_registration_tokens WHERE contact_id = ?;`,
    args: [id],
  });

  await db.execute({
    sql: `DELETE FROM contacts WHERE id = ?;`,
    args: [id],
  });

  await createAuditLog({
    actor_type: "owner",
    action: "deleted_contact",
    target_type: "contacts",
    target_id: id,
    metadata: JSON.stringify({ contact_id: id }),
  });
}

// Registration Token Generator & Validator
export async function createContactRegistrationToken(contactId: string): Promise<{ rawToken: string; link: string; expiresAt: string }> {
  await initDb();
  const db = getDbClient();
  const profile = await getProfile();
  const integ = await getTelegramIntegration();

  const rawToken = crypto.randomBytes(16).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const tokenId = `token_${crypto.randomUUID()}`;
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours
  const expiresAt = expires.toISOString();

  await db.execute({
    sql: `INSERT INTO contact_registration_tokens (id, owner_id, contact_id, token_hash, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?);`,
    args: [tokenId, profile.id, contactId, tokenHash, expiresAt, now.toISOString()],
  });

  const link = `https://t.me/${integ.bot_username}?start=${rawToken}`;
  return { rawToken, link, expiresAt };
}

export async function verifyAndConsumeRegistrationToken(
  rawToken: string,
  telegramUserId: string,
  telegramChatId: string,
  telegramUsername?: string
): Promise<Contact | null> {
  await initDb();
  const db = getDbClient();
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const now = new Date().toISOString();

  const res = await db.execute({
    sql: `SELECT * FROM contact_registration_tokens
          WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?;`,
    args: [tokenHash, now],
  });

  if (res.rows.length === 0) return null;
  const tokenRecord = res.rows[0];
  const contactId = tokenRecord.contact_id as string;

  // Mark token consumed
  await db.execute({
    sql: `UPDATE contact_registration_tokens SET consumed_at = ? WHERE id = ?;`,
    args: [now, tokenRecord.id as string],
  });

  // Update contact identity
  await updateContact(contactId, {
    telegram_user_id: telegramUserId,
    telegram_chat_id: telegramChatId,
    telegram_username: telegramUsername || null,
    registration_status: "verified",
    identity_verified: 1,
    contact_status: "active",
  });

  await createAuditLog({
    actor_type: "telegram",
    action: "contact_verified_via_token",
    target_type: "contacts",
    target_id: contactId,
    metadata: JSON.stringify({ telegramUserId, telegramUsername }),
  });

  return getContactById(contactId);
}

// Conversations
export async function getConversations(): Promise<(Conversation & { contact_name: string; contact_username: string | null; unread_count: number; pending_draft_count: number })[]> {
  const sb = await supabaseGetConversations();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute(`
    SELECT
      c.*,
      ct.display_name AS contact_name,
      ct.telegram_username AS contact_username,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.direction = 'incoming' AND m.status = 'received') AS unread_count,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.status = 'pending_approval') AS pending_draft_count
    FROM conversations c
    JOIN contacts ct ON c.contact_id = ct.id
    ORDER BY c.last_message_at DESC;
  `);

  return res.rows as unknown as (Conversation & {
    contact_name: string;
    contact_username: string | null;
    unread_count: number;
    pending_draft_count: number;
  })[];
}

export async function getConversationById(id: string): Promise<Conversation | null> {
  const sb = await supabaseGetConversationById(id);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM conversations WHERE id = ?;",
    args: [id],
  });
  if (res.rows.length === 0) return null;
  const conv = res.rows[0] as unknown as Conversation;
  conv.contact = (await getContactById(conv.contact_id)) || undefined;
  return conv;
}

export async function getOrCreateConversation(
  ownerId: string,
  contactId: string,
  telegramChatId: string
): Promise<Conversation> {
  const sb = await supabaseGetOrCreateConversation(ownerId, contactId, telegramChatId);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM conversations WHERE contact_id = ? AND telegram_chat_id = ?;",
    args: [contactId, telegramChatId],
  });

  if (res.rows.length > 0) {
    return res.rows[0] as unknown as Conversation;
  }

  const id = `conv_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO conversations (id, owner_id, contact_id, telegram_chat_id, status, last_message_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'active', ?, ?, ?);`,
    args: [id, ownerId, contactId, telegramChatId, now, now, now],
  });

  return (await getConversationById(id))!;
}

// Messages & Drafts
export async function getMessages(conversationId: string): Promise<Message[]> {
  const sb = await supabaseGetMessages(conversationId);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC;",
    args: [conversationId],
  });
  return res.rows as unknown as Message[];
}

export async function getRecentConversationHistory(conversationId: string, limit = 8): Promise<Message[]> {
  const sb = await supabaseGetRecentConversationHistory(conversationId, limit);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: `SELECT * FROM messages
          WHERE conversation_id = ? AND (status = 'sent' OR direction = 'incoming')
          ORDER BY created_at DESC LIMIT ?;`,
    args: [conversationId, limit],
  });
  return (res.rows as unknown as Message[]).reverse();
}

export async function getPendingApprovalDrafts(): Promise<
  (Message & {
    contact_name: string;
    contact_username: string | null;
    contact_id: string;
    telegram_chat_id: string;
    incoming_message_body?: string;
  })[]
> {
  const sb = await supabaseGetPendingApprovalDrafts();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute(`
    SELECT
      m.*,
      ct.display_name AS contact_name,
      ct.telegram_username AS contact_username,
      ct.id AS contact_id,
      c.telegram_chat_id,
      (
        SELECT body FROM messages im
        WHERE im.conversation_id = m.conversation_id AND im.direction = 'incoming'
        ORDER BY im.created_at DESC LIMIT 1
      ) AS incoming_message_body
    FROM messages m
    JOIN conversations c ON m.conversation_id = c.id
    JOIN contacts ct ON c.contact_id = ct.id
    WHERE m.status = 'pending_approval'
    ORDER BY m.created_at DESC;
  `);

  return res.rows as unknown as (Message & {
    contact_name: string;
    contact_username: string | null;
    contact_id: string;
    telegram_chat_id: string;
    incoming_message_body?: string;
  })[];
}

export async function getDraftById(id: string): Promise<Message | null> {
  const sb = await supabaseGetDraftById(id);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM messages WHERE id = ?;",
    args: [id],
  });
  if (res.rows.length === 0) return null;
  return res.rows[0] as unknown as Message;
}

export async function isTelegramUpdateProcessed(updateId: string | number): Promise<boolean> {
  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT id FROM messages WHERE telegram_update_id = ?;",
    args: [String(updateId)],
  });
  return res.rows.length > 0;
}

export async function createIncomingMessage(data: {
  ownerId: string;
  conversationId: string;
  telegramMessageId?: string;
  telegramUpdateId?: string;
  body: string;
  detectedLanguage?: string;
}): Promise<Message> {
  const sb = await supabaseCreateIncomingMessage(data);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const id = `msg_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO messages (
      id, owner_id, conversation_id, telegram_message_id, telegram_update_id,
      direction, sender_type, body, detected_language, status, ai_generated,
      draft_version, approval_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'incoming', 'contact', ?, ?, 'received', 0, 1, 'none', ?, ?);`,
    args: [
      id,
      data.ownerId,
      data.conversationId,
      data.telegramMessageId || null,
      data.telegramUpdateId || null,
      data.body,
      data.detectedLanguage || null,
      now,
      now,
    ],
  });

  await db.execute({
    sql: `UPDATE conversations SET last_message_at = ?, updated_at = ? WHERE id = ?;`,
    args: [now, now, data.conversationId],
  });

  return (await getDraftById(id))!;
}

export async function createAiDraft(data: {
  ownerId: string;
  conversationId: string;
  body: string;
  detectedLanguage?: string;
}): Promise<Message> {
  const sb = await supabaseCreateAiDraft(data);
  if (sb) {
    await createAuditLog({
      actor_type: "ai",
      action: "generated_draft",
      target_type: "messages",
      target_id: sb.id,
      metadata: JSON.stringify({ length: data.body.length, language: data.detectedLanguage }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const id = `draft_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO messages (
      id, owner_id, conversation_id, direction, sender_type, body,
      detected_language, status, ai_generated, draft_version, approval_status,
      created_at, updated_at
    ) VALUES (?, ?, ?, 'outgoing', 'ai', ?, ?, 'pending_approval', 1, 1, 'pending', ?, ?);`,
    args: [id, data.ownerId, data.conversationId, data.body, data.detectedLanguage || null, now, now],
  });

  await createAuditLog({
    actor_type: "ai",
    action: "generated_draft",
    target_type: "messages",
    target_id: id,
    metadata: JSON.stringify({ length: data.body.length, language: data.detectedLanguage }),
  });

  return (await getDraftById(id))!;
}

export async function updateDraftContent(id: string, newBody: string): Promise<Message> {
  const sb = await supabaseUpdateDraftContent(id, newBody);
  if (sb) {
    await createAuditLog({
      actor_type: "owner",
      action: "edited_draft",
      target_type: "messages",
      target_id: id,
      metadata: JSON.stringify({ length: newBody.length }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const current = await getDraftById(id);
  if (!current) throw new Error("Draft not found");

  // Invalidate any prior approval and increment version
  const newVersion = current.draft_version + 1;
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE messages
          SET body = ?, draft_version = ?, status = 'pending_approval', approval_status = 'pending',
              approved_by = NULL, approved_at = NULL, updated_at = ?
          WHERE id = ?;`,
    args: [newBody, newVersion, now, id],
  });

  await createAuditLog({
    actor_type: "owner",
    action: "edited_draft",
    target_type: "messages",
    target_id: id,
    metadata: JSON.stringify({ new_version: newVersion, length: newBody.length }),
  });

  return (await getDraftById(id))!;
}

export async function approveDraft(id: string, approvedBy = "owner"): Promise<Message> {
  const sb = await supabaseApproveDraft(id, approvedBy);
  if (sb) {
    await createAuditLog({
      actor_type: "owner",
      action: "approved_draft",
      target_type: "messages",
      target_id: id,
      metadata: JSON.stringify({ approved_by: approvedBy }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const current = await getDraftById(id);
  if (!current) throw new Error("Draft not found");
  if (current.status !== "pending_approval") {
    throw new Error(`Cannot approve draft in status: ${current.status}`);
  }

  const now = new Date().toISOString();

  // Atomically mark approved & sending
  await db.execute({
    sql: `UPDATE messages
          SET status = 'approved', approval_status = 'approved', approved_by = ?,
              approved_at = ?, updated_at = ?
          WHERE id = ? AND status = 'pending_approval';`,
    args: [approvedBy, now, now, id],
  });

  await createAuditLog({
    actor_type: "owner",
    action: "approved_draft",
    target_type: "messages",
    target_id: id,
    metadata: JSON.stringify({ approved_by: approvedBy }),
  });

  return (await getDraftById(id))!;
}

export async function markDraftSent(id: string, telegramMessageId: string): Promise<Message> {
  const sb = await supabaseMarkDraftSent(id, telegramMessageId);
  if (sb) {
    await createAuditLog({
      actor_type: "telegram",
      action: "message_sent_to_telegram",
      target_type: "messages",
      target_id: id,
      metadata: JSON.stringify({ telegram_message_id: telegramMessageId }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE messages
          SET status = 'sent', telegram_message_id = ?, sent_at = ?, updated_at = ?
          WHERE id = ?;`,
    args: [telegramMessageId, now, now, id],
  });

  const msg = await getDraftById(id);
  if (msg) {
    await db.execute({
      sql: `UPDATE conversations SET last_message_at = ?, updated_at = ? WHERE id = ?;`,
      args: [now, now, msg.conversation_id],
    });
  }

  await createAuditLog({
    actor_type: "telegram",
    action: "message_sent_to_telegram",
    target_type: "messages",
    target_id: id,
    metadata: JSON.stringify({ telegram_message_id: telegramMessageId }),
  });

  return msg!;
}

export async function markDraftFailed(id: string, error: string): Promise<Message> {
  const sb = await supabaseMarkDraftFailed(id);
  if (sb) {
    await createAuditLog({
      actor_type: "system",
      action: "send_failed",
      target_type: "messages",
      target_id: id,
      metadata: JSON.stringify({ error }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE messages SET status = 'failed', updated_at = ? WHERE id = ?;`,
    args: [now, id],
  });

  await createAuditLog({
    actor_type: "system",
    action: "send_failed",
    target_type: "messages",
    target_id: id,
    metadata: JSON.stringify({ error }),
  });

  return (await getDraftById(id))!;
}

export async function rejectDraft(id: string): Promise<Message> {
  const sb = await supabaseRejectDraft(id);
  if (sb) {
    await createAuditLog({
      actor_type: "owner",
      action: "rejected_draft",
      target_type: "messages",
      target_id: id,
      metadata: JSON.stringify({ status: "rejected" }),
    });
    return sb;
  }

  await initDb();
  const db = getDbClient();
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE messages
          SET status = 'rejected', approval_status = 'rejected', updated_at = ?
          WHERE id = ?;`,
    args: [now, id],
  });

  await createAuditLog({
    actor_type: "owner",
    action: "rejected_draft",
    target_type: "messages",
    target_id: id,
    metadata: JSON.stringify({ status: "rejected" }),
  });

  return (await getDraftById(id))!;
}

// Audit Logs
export async function createAuditLog(data: {
  actor_type: 'owner' | 'ai' | 'telegram' | 'system';
  action: string;
  target_type: string;
  target_id: string;
  metadata?: string;
}): Promise<AuditLog> {
  const sb = await supabaseCreateAuditLog({
    actor_type: data.actor_type,
    action: data.action,
    target_type: data.target_type,
    target_id: data.target_id,
    metadata: data.metadata || "{}",
  });
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const profile = await getProfile();
  const id = `log_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO audit_logs (id, owner_id, actor_type, action, target_type, target_id, metadata, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    args: [id, profile.id, data.actor_type, data.action, data.target_type, data.target_id, data.metadata || "{}", now],
  });

  return {
    id,
    owner_id: profile.id,
    actor_type: data.actor_type,
    action: data.action,
    target_type: data.target_type,
    target_id: data.target_id,
    metadata: data.metadata || "{}",
    created_at: now,
  };
}

export async function getAuditLogs(limit = 50): Promise<AuditLog[]> {
  const sb = await supabaseGetAuditLogs(limit);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const res = await db.execute({
    sql: "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?;",
    args: [limit],
  });
  return res.rows as unknown as AuditLog[];
}

// Dashboard statistics
export async function getDashboardStats() {
  const sb = await supabaseGetDashboardStats();
  if (sb) return sb;

  await initDb();
  const db = getDbClient();

  const settings = await getAssistantSettings();
  const integ = await getTelegramIntegration();

  const contactsRes = await db.execute("SELECT COUNT(*) AS total FROM contacts WHERE contact_status = 'active';");
  const pendingDraftsRes = await db.execute("SELECT COUNT(*) AS total FROM messages WHERE status = 'pending_approval';");
  const incomingMessagesRes = await db.execute("SELECT COUNT(*) AS total FROM messages WHERE direction = 'incoming';");
  const sentMessagesRes = await db.execute("SELECT COUNT(*) AS total FROM messages WHERE status = 'sent';");
  const failedSendsRes = await db.execute("SELECT COUNT(*) AS total FROM messages WHERE status = 'failed';");

  return {
    assistant_enabled: settings.is_enabled === 1,
    emergency_paused: settings.emergency_paused === 1,
    operating_mode: settings.operating_mode,
    bot_username: integ.bot_username,
    connection_status: integ.connection_status,
    webhook_status: integ.webhook_status,
    active_contacts: Number(contactsRes.rows[0]?.total || 0),
    pending_drafts: Number(pendingDraftsRes.rows[0]?.total || 0),
    messages_received: Number(incomingMessagesRes.rows[0]?.total || 0),
    messages_sent: Number(sentMessagesRes.rows[0]?.total || 0),
    failed_sends: Number(failedSendsRes.rows[0]?.total || 0),
  };
}

export async function createOutgoingMessage(data: {
  ownerId: string;
  conversationId: string;
  telegramMessageId: string;
  body: string;
  senderType?: 'owner' | 'ai';
}): Promise<Message> {
  const sb = await supabaseCreateOutgoingMessage(data);
  if (sb) return sb;

  await initDb();
  const db = getDbClient();
  const messageId = `msg_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO messages (
      id, owner_id, conversation_id, telegram_message_id, direction,
      sender_type, body, status, ai_generated, draft_version,
      approval_status, approved_by, approved_at, sent_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'outgoing', ?, ?, 'sent', ?, 1, 'approved', 'owner', ?, ?, ?, ?);`,
    args: [
      messageId,
      data.ownerId,
      data.conversationId,
      data.telegramMessageId,
      data.senderType || "owner",
      data.body,
      data.senderType === "ai" ? 1 : 0,
      now,
      now,
      now,
      now,
    ],
  });

  await db.execute({
    sql: `UPDATE conversations SET last_message_at = ?, updated_at = ? WHERE id = ?;`,
    args: [now, now, data.conversationId],
  });

  return (await getDraftById(messageId))!;
}
