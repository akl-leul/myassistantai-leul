import {
  approveDraft,
  getAssistantSettings,
  getConversationById,
  getDraftById,
  markDraftFailed,
  markDraftSent,
  rejectDraft,
  updateDraftContent,
  getRecentConversationHistory,
  getContactById,
} from "../db/repository";
import { sendMessage } from "../telegram/client";
import { generateReply } from "../ai/provider";
import { Message } from "../db/types";

export interface ApprovalResult {
  success: boolean;
  message?: Message;
  error?: string;
}

export async function approveAndSendDraft(
  draftId: string,
  approvedBy = "owner"
): Promise<ApprovalResult> {
  const settings = await getAssistantSettings();

  if (settings.emergency_paused === 1) {
    return {
      success: false,
      error: "Emergency pause is active. Outgoing sends are strictly blocked.",
    };
  }

  if (settings.is_enabled === 0) {
    return {
      success: false,
      error: "Personal AI Assistant is currently disabled.",
    };
  }

  const draft = await getDraftById(draftId);
  if (!draft) {
    return { success: false, error: "Draft not found" };
  }

  if (draft.status !== "pending_approval") {
    return {
      success: false,
      error: `Draft is not in pending_approval state (current status: ${draft.status})`,
    };
  }

  const conversation = await getConversationById(draft.conversation_id);
  if (!conversation) {
    return { success: false, error: "Conversation not found" };
  }

  const contact = await getContactById(conversation.contact_id);
  if (!contact || contact.contact_status !== "active") {
    return {
      success: false,
      error: "Contact is not active or authorized for messaging",
    };
  }

  // Atomically mark approved in DB first
  await approveDraft(draftId, approvedBy);

  // Send message to Telegram chat
  try {
    const telegramRes = await sendMessage(conversation.telegram_chat_id, draft.body);
    const sentMessage = await markDraftSent(draftId, String(telegramRes.message_id));

    return {
      success: true,
      message: sentMessage,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`Failed to deliver message ${draftId} to Telegram:`, errorMessage);
    await markDraftFailed(draftId, errorMessage);
    return {
      success: false,
      error: `Telegram delivery error: ${errorMessage}`,
    };
  }
}

export async function editAndApproveDraft(
  draftId: string,
  newBody: string,
  approvedBy = "owner"
): Promise<ApprovalResult> {
  if (!newBody || newBody.trim().length === 0) {
    return { success: false, error: "Message content cannot be empty" };
  }

  // Updating the draft automatically invalidates any prior approval and bumps version
  await updateDraftContent(draftId, newBody.trim());

  // Explicitly approve the newly updated version
  return approveAndSendDraft(draftId, approvedBy);
}

export async function rejectDraftById(draftId: string): Promise<ApprovalResult> {
  const draft = await getDraftById(draftId);
  if (!draft) {
    return { success: false, error: "Draft not found" };
  }

  const updated = await rejectDraft(draftId);
  return {
    success: true,
    message: updated,
  };
}

export async function regenerateDraft(draftId: string): Promise<ApprovalResult> {
  const currentDraft = await getDraftById(draftId);
  if (!currentDraft) {
    return { success: false, error: "Draft not found" };
  }

  const conversation = await getConversationById(currentDraft.conversation_id);
  if (!conversation) {
    return { success: false, error: "Conversation not found" };
  }

  const contact = await getContactById(conversation.contact_id);
  const settings = await getAssistantSettings();
  const history = await getRecentConversationHistory(conversation.id);

  // Find incoming trigger message
  const incoming = history.find((m) => m.direction === "incoming");
  const incomingText = incoming ? incoming.body : "Hello";

  let personalityConfig = undefined;
  try {
    personalityConfig = JSON.parse(settings.personality_config);
  } catch {
    // default
  }

  const newAiReply = await generateReply({
    incomingMessage: incomingText,
    conversationHistory: history,
    contactName: contact?.display_name || "Contact",
    contactRelationship: contact?.relationship_description,
    languagePreference: contact?.language_preference || settings.default_language,
    personalityConfig,
  });

  // Mark old draft as cancelled or replaced
  await updateDraftContent(draftId, newAiReply.draftText);

  const updated = await getDraftById(draftId);
  return {
    success: true,
    message: updated || undefined,
  };
}
