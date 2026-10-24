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
