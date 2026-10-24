import { createClient, type Client } from "@libsql/client";
import fs from "fs";
import path from "path";

let clientInstance: Client | null = null;
let initialized = false;

export function getDbClient(): Client {
  if (clientInstance) {
    return clientInstance;
  }

  let dbUrl = process.env.DATABASE_URL || "file:data/app.db";

  // In Vercel or serverless environments, /var/task is strictly read-only; use /tmp
  const isServerless =
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
    (typeof process.cwd === "function" && process.cwd().startsWith("/var/task"));

  if (isServerless && dbUrl.startsWith("file:") && !dbUrl.includes("/tmp/")) {
    dbUrl = "file:/tmp/app.db";
  }

  if (dbUrl.startsWith("file:")) {
    const rawPath = dbUrl.replace("file:", "");
    if (!rawPath.startsWith("/tmp")) {
      const dir = path.dirname(path.resolve(process.cwd(), rawPath));
      try {
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      } catch (err) {
        console.warn(`[getDbClient] Cannot create directory ${dir}, redirecting to /tmp/app.db:`, err);
        dbUrl = "file:/tmp/app.db";
      }
    }
  }

  clientInstance = createClient({
    url: dbUrl,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  });

  return clientInstance;
}

export async function initDb(): Promise<void> {
  if (initialized) return;

  const db = getDbClient();

  // Create core tables
  await db.execute(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      auth_user_id TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      timezone TEXT DEFAULT 'Africa/Addis_Ababa',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS assistant_settings (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      is_enabled INTEGER DEFAULT 1,
      emergency_paused INTEGER DEFAULT 0,
      operating_mode TEXT DEFAULT 'approval_required',
      personality_config TEXT NOT NULL,
      default_language TEXT DEFAULT 'auto',
      reply_rules TEXT NOT NULL,
      quiet_hours TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES profiles(id)
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS telegram_integrations (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      bot_username TEXT NOT NULL,
      telegram_bot_user_id TEXT NOT NULL,
      encrypted_bot_token_reference TEXT NOT NULL,
      connection_status TEXT DEFAULT 'connected',
      webhook_status TEXT DEFAULT 'not_configured',
      last_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES profiles(id)
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      telegram_username TEXT,
      telegram_user_id TEXT,
      telegram_chat_id TEXT,
      registration_status TEXT DEFAULT 'verified',
      identity_verified INTEGER DEFAULT 1,
      contact_status TEXT DEFAULT 'active',
      auto_reply_enabled INTEGER DEFAULT 1,
      language_preference TEXT DEFAULT 'auto',
      relationship_description TEXT,
      communication_preferences TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES profiles(id)
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS contact_registration_tokens (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      contact_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES profiles(id),
      FOREIGN KEY (contact_id) REFERENCES contacts(id)
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      contact_id TEXT NOT NULL,
      telegram_chat_id TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      summary TEXT,
      last_message_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES profiles(id),
      FOREIGN KEY (contact_id) REFERENCES contacts(id)
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      telegram_message_id TEXT,
      telegram_update_id TEXT UNIQUE,
      direction TEXT NOT NULL,
      sender_type TEXT NOT NULL,
      body TEXT NOT NULL,
      detected_language TEXT,
      status TEXT NOT NULL,
      ai_generated INTEGER DEFAULT 0,
      draft_version INTEGER DEFAULT 1,
      approval_status TEXT DEFAULT 'none',
      approved_by TEXT,
      approved_at TEXT,
      sent_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES profiles(id),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS processing_jobs (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      incoming_message_id TEXT NOT NULL,
      job_type TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      attempts INTEGER DEFAULT 0,
      available_at TEXT NOT NULL,
      locked_at TEXT,
      completed_at TEXT,
      last_error_code TEXT,
      created_at TEXT NOT NULL
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS conversation_memory (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      memory_type TEXT NOT NULL,
      memory_content TEXT NOT NULL,
      source_message_ids TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      actor_type TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      metadata TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Create indexes
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_contacts_telegram_user ON contacts(telegram_user_id);`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_conversations_chat ON conversations(telegram_chat_id);`);
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);`);

  // Migration: Ensure auto_reply_enabled column exists in contacts
  try {
    await db.execute(`ALTER TABLE contacts ADD COLUMN auto_reply_enabled INTEGER DEFAULT 1;`);
  } catch {
    // Column already exists
  }

  // Update existing settings to autonomous
  try {
    await db.execute(`UPDATE assistant_settings SET operating_mode = 'autonomous';`);
  } catch {
    // ignore
  }

  // Seed default owner profile and settings if none exists
  const profileRes = await db.execute("SELECT id FROM profiles LIMIT 1;");
  if (profileRes.rows.length === 0) {
    const ownerId = "owner_default_leul";
    const now = new Date().toISOString();

    await db.execute({
      sql: `INSERT INTO profiles (id, auth_user_id, display_name, timezone, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?);`,
      args: [ownerId, "auth_owner_1", "Leul", "Africa/Addis_Ababa", now, now],
    });

    const defaultPersonality = {
      assistant_name: "Leul AI Representative",
      owner_display_name: "Leul",
      communication_style: "casual",
      formality: 2,
      humor: 3,
      emoji_frequency: "moderate",
      typical_response_length: "concise",
      common_expressions: ["Eshi", "Betam tiru", "Ayzohe", "Thanks bro"],
      preferred_greetings: ["Selam", "Endet neh?", "Endet nesh?", "Hey!"],
      expressions_to_avoid: ["No worries at all! As an AI language model...", "Certainly! How may I assist you?"],
      allowed_topics: ["General catch-up", "Project discussions", "Availability", "Casual chat"],
      sensitive_topics: ["Financial commitments", "Signing agreements", "Private passwords", "Exact location"],
      transparency_wording: "I am Leul's AI assistant helping prepare his response.",
      unfamiliar_questions_action: "defer_to_owner",
    };

    const defaultReplyRules = {
      auto_clarify_ambiguous: true,
      max_draft_length: 500,
      require_owner_approval_for_all: true,
      match_incoming_language: true,
      prefer_transliteration_for_latin_amharic: true,
    };

    const defaultQuietHours = {
      enabled: false,
      start: "23:00",
      end: "07:00",
    };

    await db.execute({
      sql: `INSERT INTO assistant_settings (id, owner_id, is_enabled, emergency_paused, operating_mode, personality_config, default_language, reply_rules, quiet_hours, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        "settings_default",
        ownerId,
        1,
        0,
        "autonomous",
        JSON.stringify(defaultPersonality),
        "auto",
        JSON.stringify(defaultReplyRules),
        JSON.stringify(defaultQuietHours),
        now,
        now,
      ],
    });

    // Default Telegram integration for @aileulbot
    await db.execute({
      sql: `INSERT INTO telegram_integrations (id, owner_id, bot_username, telegram_bot_user_id, encrypted_bot_token_reference, connection_status, webhook_status, last_verified_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        "tg_integ_default",
        ownerId,
        "aileulbot",
        "8667615310",
        "env:TELEGRAM_BOT_TOKEN",
        "connected",
        "not_configured",
        now,
        now,
        now,
      ],
    });

    // Add initial log
    await db.execute({
      sql: `INSERT INTO audit_logs (id, owner_id, actor_type, action, target_type, target_id, metadata, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        "log_init",
        ownerId,
        "system",
        "system_initialized",
        "profiles",
        ownerId,
        JSON.stringify({ message: "Personal AI Representative initialized for Leul (@aileulbot)" }),
        now,
      ],
    });
  }

  initialized = true;
}
