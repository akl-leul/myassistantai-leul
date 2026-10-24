export type OperatingMode = 'approval_required' | 'autonomous';
export type ContactRegistrationStatus = 'pending' | 'verified' | 'rejected';
export type ContactStatus = 'active' | 'muted' | 'disabled' | 'blocked';
export type LanguagePreference = 'auto' | 'amharic_ethiopic' | 'amharic_latin' | 'english' | 'mixed';

export type MessageDirection = 'incoming' | 'outgoing';
export type SenderType = 'contact' | 'owner' | 'ai';

export type DraftState =
  | 'received'
  | 'queued'
  | 'processing'
  | 'draft_ready'
  | 'pending_approval'
  | 'approved'
  | 'sending'
  | 'sent'
  | 'failed'
  | 'rejected'
  | 'cancelled';

export type ApprovalStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface Profile {
  id: string;
  auth_user_id: string;
  display_name: string;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface PersonalityConfig {
  assistant_name: string;
  owner_display_name: string;
  communication_style: 'casual' | 'balanced' | 'formal';
  formality: number; // 1-5
  humor: number; // 1-5
  emoji_frequency: 'none' | 'rare' | 'moderate' | 'frequent';
  typical_response_length: 'concise' | 'balanced' | 'detailed';
  common_expressions: string[];
  preferred_greetings: string[];
  expressions_to_avoid: string[];
  allowed_topics: string[];
  sensitive_topics: string[];
  transparency_wording: string;
  unfamiliar_questions_action: 'express_uncertainty' | 'ask_clarification' | 'defer_to_owner';
}

export interface AssistantSettings {
  id: string;
  owner_id: string;
  is_enabled: number; // 1 or 0
  emergency_paused: number; // 1 or 0
  operating_mode: OperatingMode;
  personality_config: string; // JSON
  default_language: LanguagePreference;
  reply_rules: string; // JSON
  quiet_hours: string; // JSON
  created_at: string;
  updated_at: string;
}

export interface TelegramIntegration {
  id: string;
  owner_id: string;
  bot_username: string;
  telegram_bot_user_id: string;
  encrypted_bot_token_reference: string;
  connection_status: 'connected' | 'disconnected' | 'error';
  webhook_status: 'configured' | 'not_configured' | 'error';
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  owner_id: string;
  display_name: string;
  telegram_username: string | null;
  telegram_user_id: string | null;
  telegram_chat_id: string | null;
  registration_status: ContactRegistrationStatus;
  identity_verified: number; // 1 or 0
  contact_status: ContactStatus;
  auto_reply_enabled: number; // 1 or 0
  language_preference: LanguagePreference;
  relationship_description: string | null;
  communication_preferences: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContactRegistrationToken {
  id: string;
  owner_id: string;
  contact_id: string;
  token_hash: string;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  owner_id: string;
  contact_id: string;
  telegram_chat_id: string;
  status: 'active' | 'paused' | 'archived';
  summary: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  // joined fields
  contact?: Contact;
}

export interface Message {
  id: string;
  owner_id: string;
  conversation_id: string;
  telegram_message_id: string | null;
  telegram_update_id: string | null;
  direction: MessageDirection;
  sender_type: SenderType;
  body: string;
  detected_language: string | null;
  status: DraftState;
  ai_generated: number; // 1 or 0
  draft_version: number;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProcessingJob {
  id: string;
  owner_id: string;
  conversation_id: string;
  incoming_message_id: string;
  job_type: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  attempts: number;
  available_at: string;
  locked_at: string | null;
  completed_at: string | null;
  last_error_code: string | null;
  created_at: string;
}

export interface ConversationMemory {
  id: string;
  owner_id: string;
  conversation_id: string;
  memory_type: string;
  memory_content: string;
  source_message_ids: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  owner_id: string;
  actor_type: 'owner' | 'ai' | 'telegram' | 'system';
  action: string;
  target_type: string;
  target_id: string;
  metadata: string;
  created_at: string;
}
