import { getSupabase } from "./supabase-client";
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

export async function supabaseGetProfile(): Promise<Profile | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("profiles").select("*").limit(1).maybeSingle();
  if (error || !data) return null;
  return data as Profile;
}

export async function supabaseGetAssistantSettings(): Promise<AssistantSettings | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("assistant_settings").select("*").limit(1).maybeSingle();
  if (error || !data) return null;
  return data as AssistantSettings;
}

export async function supabaseUpdateAssistantSettings(updates: Partial<AssistantSettings>): Promise<AssistantSettings | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const current = await supabaseGetAssistantSettings();
  if (!current) return null;

  const { data, error } = await supabase
    .from("assistant_settings")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", current.id)
    .select()
    .single();

  if (error) return null;
  return data as AssistantSettings;
}

export async function supabaseGetTelegramIntegration(): Promise<TelegramIntegration | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("telegram_integrations").select("*").limit(1).maybeSingle();
  if (error || !data) return null;
  return data as TelegramIntegration;
}

export async function supabaseUpdateTelegramIntegration(updates: Partial<TelegramIntegration>): Promise<TelegramIntegration | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const current = await supabaseGetTelegramIntegration();
  if (!current) return null;

  const { data, error } = await supabase
    .from("telegram_integrations")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", current.id)
    .select()
    .single();

  if (error) return null;
  return data as TelegramIntegration;
}

export async function supabaseGetContacts(): Promise<Contact[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("contacts").select("*").order("updated_at", { ascending: false });
  if (error || !data) return null;
  return data as Contact[];
}

export async function supabaseGetContactById(id: string): Promise<Contact | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("contacts").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return data as Contact;
}

export async function supabaseGetContactByTelegramUsername(username: string): Promise<Contact | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const clean = username.replace(/^@/, "").trim().toLowerCase();
  const { data, error } = await supabase
    .from("contacts")
    .select("*")
    .ilike("telegram_username", clean)
    .maybeSingle();

  if (error || !data) return null;
  return data as Contact;
}

export async function supabaseGetContactByTelegramUser(telegramUserId: string): Promise<Contact | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("contacts")
    .select("*")
    .eq("telegram_user_id", telegramUserId)
    .maybeSingle();

  if (error || !data) return null;
  return data as Contact;
}

export async function supabaseCreateContact(data: {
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
}): Promise<Contact | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const profile = await supabaseGetProfile();
  if (!profile) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const insertPayload = {
    id,
    owner_id: profile.id,
    display_name: data.display_name,
    telegram_username: data.telegram_username ? data.telegram_username.replace(/^@/, "").trim() : null,
    telegram_user_id: data.telegram_user_id || null,
    telegram_chat_id: data.telegram_chat_id || null,
    registration_status: data.registration_status || "verified",
    identity_verified: data.identity_verified !== undefined ? (data.identity_verified ? 1 : 0) : 1,
    contact_status: data.contact_status || "active",
    language_preference: data.language_preference || "auto",
    relationship_description: data.relationship_description || null,
    communication_preferences: data.communication_preferences || null,
    notes: data.notes || null,
    created_at: now,
    updated_at: now,
  };

  const { data: created, error } = await supabase.from("contacts").insert(insertPayload).select().single();
  if (error || !created) {
    console.error("Supabase createContact error:", error);
    return null;
  }
  return created as Contact;
}

export async function supabaseUpdateContact(id: string, updates: Partial<Contact>): Promise<Contact | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const payload: Record<string, unknown> = {
    ...updates,
    updated_at: new Date().toISOString(),
  };

  if (updates.telegram_username) {
    payload.telegram_username = updates.telegram_username.replace(/^@/, "").trim();
  }

  // Remove auto_reply_enabled if not in schema cache
  delete payload.auto_reply_enabled;

  const { data, error } = await supabase.from("contacts").update(payload).eq("id", id).select().single();
  if (error || !data) return null;
  return data as Contact;
}

export async function supabaseDeleteContact(id: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;
  const { error } = await supabase.from("contacts").delete().eq("id", id);
  return !error;
}

export async function supabaseGetOrCreateConversation(
  ownerId: string,
  contactId: string,
  telegramChatId: string
): Promise<Conversation | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data: existing } = await supabase
    .from("conversations")
    .select("*")
    .eq("contact_id", contactId)
    .eq("telegram_chat_id", telegramChatId)
    .maybeSingle();

  if (existing) return existing as Conversation;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const { data: created, error } = await supabase
    .from("conversations")
    .insert({
      id,
      owner_id: ownerId,
      contact_id: contactId,
      telegram_chat_id: telegramChatId,
      status: "active",
      last_message_at: now,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error || !created) return null;
  return created as Conversation;
}

export async function supabaseGetRecentConversationHistory(conversationId: string, limit = 8): Promise<Message[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .in("status", ["sent", "received"])
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) return null;
  return (data as Message[]).reverse();
}

export async function supabaseCreateIncomingMessage(data: {
  ownerId: string;
  conversationId: string;
  telegramMessageId?: string;
  telegramUpdateId?: string;
  body: string;
  detectedLanguage?: string;
}): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const { data: created, error } = await supabase
    .from("messages")
    .insert({
      id,
      owner_id: data.ownerId,
      conversation_id: data.conversationId,
      telegram_message_id: data.telegramMessageId || null,
      telegram_update_id: data.telegramUpdateId || null,
      direction: "incoming",
      sender_type: "contact",
      body: data.body,
      detected_language: data.detectedLanguage || null,
      status: "received",
      ai_generated: 0,
      draft_version: 1,
      approval_status: "none",
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error || !created) return null;

  await supabase
    .from("conversations")
    .update({ last_message_at: now, updated_at: now })
    .eq("id", data.conversationId);

  return created as Message;
}

export async function supabaseCreateAuditLog(data: {
  actor_type: 'owner' | 'ai' | 'telegram' | 'system';
  action: string;
  target_type: string;
  target_id: string;
  metadata: string;
}): Promise<AuditLog | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const profile = await supabaseGetProfile();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const { data: created } = await supabase
    .from("audit_logs")
    .insert({
      id,
      owner_id: profile ? profile.id : "5b7268d5-19da-429a-902e-c4fb534b0446",
      actor_type: data.actor_type,
      action: data.action,
      target_type: data.target_type,
      target_id: data.target_id,
      metadata: data.metadata,
      created_at: now,
    })
    .select()
    .single();

  return (created as AuditLog) || null;
}

export async function supabaseGetConversations(): Promise<(Conversation & {
  contact_name: string;
  contact_username: string | null;
  unread_count: number;
  pending_draft_count: number;
})[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data: convs, error } = await supabase
    .from("conversations")
    .select("*, contacts(*)")
    .order("last_message_at", { ascending: false });

  if (error || !convs) return null;

  const convIds = convs.map((c) => c.id);
  const unreadMap = new Map<string, number>();
  const pendingMap = new Map<string, number>();

  if (convIds.length > 0) {
    const { data: msgs } = await supabase
      .from("messages")
      .select("conversation_id, direction, status")
      .in("conversation_id", convIds);

    if (msgs) {
      for (const m of msgs) {
        if (m.direction === "incoming" && m.status === "received") {
          unreadMap.set(m.conversation_id, (unreadMap.get(m.conversation_id) || 0) + 1);
        }
        if (m.status === "pending_approval") {
          pendingMap.set(m.conversation_id, (pendingMap.get(m.conversation_id) || 0) + 1);
        }
      }
    }
  }

  return convs.map((c) => {
    const contact = c.contacts as Contact | null;
    return {
      id: c.id,
      owner_id: c.owner_id,
      contact_id: c.contact_id,
      telegram_chat_id: c.telegram_chat_id,
      status: c.status,
      summary: (c.summary as string) || null,
      last_message_at: c.last_message_at,
      created_at: c.created_at,
      updated_at: c.updated_at,
      contact_name: contact?.display_name || "Unknown",
      contact_username: contact?.telegram_username || null,
      unread_count: unreadMap.get(c.id) || 0,
      pending_draft_count: pendingMap.get(c.id) || 0,
      contact: contact || undefined,
    };
  });
}

export async function supabaseGetConversationById(id: string): Promise<Conversation | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data: conv, error } = await supabase
    .from("conversations")
    .select("*, contacts(*)")
    .eq("id", id)
    .maybeSingle();

  if (error || !conv) return null;
  const contact = conv.contacts as Contact | null;
  return {
    ...conv,
    contact: contact || undefined,
  } as Conversation;
}

export async function supabaseGetMessages(conversationId: string): Promise<Message[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error || !data) return null;
  return data as Message[];
}

export async function supabaseGetDraftById(id: string): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;
  return data as Message;
}

export async function supabaseGetPendingApprovalDrafts(): Promise<
  (Message & {
    contact_name: string;
    contact_username: string | null;
    contact_id: string;
    telegram_chat_id: string;
    incoming_message_body?: string;
  })[] | null
> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data: drafts, error } = await supabase
    .from("messages")
    .select("*, conversations(*, contacts(*))")
    .eq("status", "pending_approval")
    .order("created_at", { ascending: false });

  if (error || !drafts) return null;

  return drafts.map((d: Record<string, unknown>) => {
    const conv = d.conversations as { contact_id?: string; telegram_chat_id?: string; contacts?: Contact } | null;
    const contact = conv?.contacts;
    return {
      ...(d as unknown as Message),
      contact_name: contact?.display_name || "Unknown",
      contact_username: contact?.telegram_username || null,
      contact_id: conv?.contact_id || "",
      telegram_chat_id: conv?.telegram_chat_id || "",
    };
  });
}

export async function supabaseCreateAiDraft(data: {
  ownerId: string;
  conversationId: string;
  body: string;
  detectedLanguage?: string;
}): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const { data: created, error } = await supabase
    .from("messages")
    .insert({
      id,
      owner_id: data.ownerId,
      conversation_id: data.conversationId,
      direction: "outgoing",
      sender_type: "ai",
      body: data.body,
      detected_language: data.detectedLanguage || null,
      status: "pending_approval",
      ai_generated: 1,
      draft_version: 1,
      approval_status: "pending",
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error || !created) return null;
  return created as Message;
}

export async function supabaseUpdateDraftContent(id: string, newBody: string): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const current = await supabaseGetDraftById(id);
  if (!current) return null;

  const newVersion = (current.draft_version || 1) + 1;
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("messages")
    .update({
      body: newBody,
      draft_version: newVersion,
      status: "pending_approval",
      approval_status: "pending",
      approved_by: null,
      approved_at: null,
      updated_at: now,
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) return null;
  return data as Message;
}

export async function supabaseApproveDraft(id: string, approvedBy = "owner"): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("messages")
    .update({
      status: "approved",
      approval_status: "approved",
      approved_by: approvedBy,
      approved_at: now,
      updated_at: now,
    })
    .eq("id", id)
    .eq("status", "pending_approval")
    .select()
    .single();

  if (error || !data) return null;
  return data as Message;
}

export async function supabaseMarkDraftSent(id: string, telegramMessageId: string): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("messages")
    .update({
      status: "sent",
      telegram_message_id: telegramMessageId,
      sent_at: now,
      updated_at: now,
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) return null;

  await supabase
    .from("conversations")
    .update({ last_message_at: now, updated_at: now })
    .eq("id", data.conversation_id);

  return data as Message;
}

export async function supabaseMarkDraftFailed(id: string): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("messages")
    .update({
      status: "failed",
      updated_at: now,
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) return null;
  return data as Message;
}

export async function supabaseRejectDraft(id: string): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("messages")
    .update({
      status: "rejected",
      approval_status: "rejected",
      updated_at: now,
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !data) return null;
  return data as Message;
}

export async function supabaseGetAuditLogs(limit = 60): Promise<AuditLog[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) return null;
  return data as AuditLog[];
}

export async function supabaseGetDashboardStats() {
  const supabase = getSupabase();
  if (!supabase) return null;

  const settings = await supabaseGetAssistantSettings();
  const integ = await supabaseGetTelegramIntegration();

  const [contactsRes, pendingDraftsRes, incomingRes, sentRes, failedRes] = await Promise.all([
    supabase.from("contacts").select("*", { count: "exact", head: true }).eq("contact_status", "active"),
    supabase.from("messages").select("*", { count: "exact", head: true }).eq("status", "pending_approval"),
    supabase.from("messages").select("*", { count: "exact", head: true }).eq("direction", "incoming"),
    supabase.from("messages").select("*", { count: "exact", head: true }).eq("status", "sent"),
    supabase.from("messages").select("*", { count: "exact", head: true }).eq("status", "failed"),
  ]);

  return {
    assistant_enabled: settings ? settings.is_enabled === 1 : true,
    emergency_paused: settings ? settings.emergency_paused === 1 : false,
    operating_mode: settings?.operating_mode || "autonomous",
    bot_username: integ?.bot_username || "me_leul_bot",
    connection_status: integ?.connection_status || "connected",
    webhook_status: integ?.webhook_status || "enabled",
    active_contacts: contactsRes.count ?? 0,
    pending_drafts: pendingDraftsRes.count ?? 0,
    messages_received: incomingRes.count ?? 0,
    messages_sent: sentRes.count ?? 0,
    failed_sends: failedRes.count ?? 0,
  };
}

export async function supabaseCreateOutgoingMessage(data: {
  ownerId: string;
  conversationId: string;
  telegramMessageId: string;
  body: string;
  senderType?: 'owner' | 'ai';
}): Promise<Message | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const { data: created, error } = await supabase
    .from("messages")
    .insert({
      id,
      owner_id: data.ownerId,
      conversation_id: data.conversationId,
      telegram_message_id: data.telegramMessageId,
      direction: "outgoing",
      sender_type: data.senderType || "owner",
      body: data.body,
      status: "sent",
      ai_generated: data.senderType === "ai" ? 1 : 0,
      draft_version: 1,
      approval_status: "approved",
      approved_by: "owner",
      approved_at: now,
      sent_at: now,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error || !created) return null;

  await supabase
    .from("conversations")
    .update({ last_message_at: now, updated_at: now })
    .eq("id", data.conversationId);

  return created as Message;
}
