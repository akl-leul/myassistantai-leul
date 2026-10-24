import {
  TelegramInlineKeyboardMarkup,
  TelegramUpdate,
  TelegramUser,
  TelegramWebhookInfo,
} from "./types";

function getBotToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN environment variable is not set");
  }
  return token;
}

const TELEGRAM_API_BASE = "https://api.telegram.org";

async function callTelegramApi<T>(method: string, body?: Record<string, unknown>): Promise<T> {
  const token = getBotToken();
  const url = `${TELEGRAM_API_BASE}/bot${token}/${method}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram API Error (${method}): ${data.description || "Unknown error"}`);
  }

  return data.result as T;
}

export async function getMe(): Promise<TelegramUser> {
  return callTelegramApi<TelegramUser>("getMe");
}

export async function sendMessage(
  chatId: string | number,
  text: string,
  options?: {
    business_connection_id?: string;
    parse_mode?: "HTML" | "Markdown" | "MarkdownV2";
    reply_markup?: TelegramInlineKeyboardMarkup;
  }
): Promise<{ message_id: number }> {
  return callTelegramApi<{ message_id: number }>("sendMessage", {
    business_connection_id: options?.business_connection_id,
    chat_id: chatId,
    text,
    parse_mode: options?.parse_mode,
    reply_markup: options?.reply_markup,
  });
}

export async function editMessageText(
  chatId: string | number,
  messageId: number,
  text: string,
  options?: {
    parse_mode?: "HTML" | "Markdown";
    reply_markup?: TelegramInlineKeyboardMarkup;
  }
): Promise<boolean> {
  return callTelegramApi<boolean>("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: options?.parse_mode,
    reply_markup: options?.reply_markup,
  });
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
  showAlert = false
): Promise<boolean> {
  return callTelegramApi<boolean>("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert,
  });
}

export async function setWebhook(
  url: string,
  secretToken?: string
): Promise<boolean> {
  return callTelegramApi<boolean>("setWebhook", {
    url,
    secret_token: secretToken,
    allowed_updates: [
      "message",
      "edited_message",
      "callback_query",
      "business_connection",
      "business_message",
      "edited_business_message",
      "deleted_business_messages",
    ],
  });
}

export async function getWebhookInfo(): Promise<TelegramWebhookInfo> {
  return callTelegramApi<TelegramWebhookInfo>("getWebhookInfo");
}

export async function deleteWebhook(dropPendingUpdates = false): Promise<boolean> {
  return callTelegramApi<boolean>("deleteWebhook", {
    drop_pending_updates: dropPendingUpdates,
  });
}

export async function getUpdates(offset = 0, limit = 100, timeout = 5): Promise<TelegramUpdate[]> {
  return callTelegramApi<TelegramUpdate[]>("getUpdates", {
    offset,
    limit,
    timeout,
    allowed_updates: [
      "message",
      "edited_message",
      "callback_query",
      "business_connection",
      "business_message",
      "edited_business_message",
      "deleted_business_messages",
    ],
  });
}

/**
 * Sends a high-priority interactive Telegram card to the owner so they can
 * approve or reject the AI draft directly from Telegram itself!
 */
export async function sendApprovalNotificationToOwner(data: {
  draftId: string;
  contactName: string;
  contactUsername?: string | null;
  incomingText: string;
  draftText: string;
  detectedLang?: string | null;
}): Promise<number | null> {
  const ownerChatId = process.env.TELEGRAM_OWNER_CHAT_ID;
  if (!ownerChatId || ownerChatId.trim() === "") {
    return null;
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const contactLabel = data.contactUsername ? `@${data.contactUsername}` : data.contactName;

  const cardText = `🔔 *New Message from ${contactLabel}*
🌐 *Language:* ${data.detectedLang || "auto"}

💬 *Their Message:*
"${data.incomingText}"

🤖 *Proposed AI Draft:*
"${data.draftText}"

⚡ *Human Approval Required* (The bot will NOT send until approved)`;

  const replyMarkup: TelegramInlineKeyboardMarkup = {
    inline_keyboard: [
      [
        { text: "✅ Approve & Send", callback_data: `approve:${data.draftId}` },
        { text: "❌ Reject", callback_data: `reject:${data.draftId}` },
      ],
      [
        { text: "🔄 Regenerate", callback_data: `regen:${data.draftId}` },
        { text: "🌐 Open Dashboard", url: `${appUrl}/approvals` },
      ],
    ],
  };

  try {
    const res = await sendMessage(ownerChatId, cardText, {
      parse_mode: "Markdown",
      reply_markup: replyMarkup,
    });
    return res.message_id;
  } catch (err) {
    console.warn("Could not deliver approval notification to owner Telegram:", err);
    return null;
  }
}
