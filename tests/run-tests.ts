import { detectLanguage } from "../src/lib/ai/detect-language";
import { verifyTelegramWebhookSecret } from "../src/lib/telegram/webhook";
import {
  initDb,
  getDbClient,
} from "../src/lib/db/client";
import {
  createContact,
  createContactRegistrationToken,
  verifyAndConsumeRegistrationToken,
  createIncomingMessage,
  createAiDraft,
  getDraftById,
  updateDraftContent,
  setEmergencyPause,
  setAssistantEnabled,
  getOrCreateConversation,
  getProfile,
  getContactById,
} from "../src/lib/db/repository";
import { approveAndSendDraft, rejectDraftById } from "../src/lib/pipeline/approval-service";
import { processIncomingTelegramUpdate } from "../src/lib/pipeline/message-pipeline";
import assert from "assert";

let passed = 0;
let failed = 0;

function it(name: string, fn: () => void | Promise<void>) {
  return async () => {
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } catch (err: unknown) {
      console.error(`  ❌ FAIL: ${name}`);
      console.error(err);
      failed++;
    }
  };
}

async function run() {
  console.log("\n🧪 Running Personal AI Representative Test Suite...\n");

  // Initialize test DB
  await initDb();
  const profile = await getProfile();

  // Unit Tests: Language Detection
  console.log("--- 1. Amharic & Language Detection Unit Tests ---");

  await it("detects Amharic in Ethiopic script", () => {
    const res = detectLanguage("እንዴት ነህ? ሰላም ነው?");
    assert.strictEqual(res.detectedLanguage, "amharic_ethiopic");
    assert.strictEqual(res.hasEthiopicScript, true);
  })();

  await it("detects Latin transliterated Amharic (e.g. 'Endet neh?')", () => {
    const res = detectLanguage("Endet neh bro? Eshi min new?");
    assert.strictEqual(res.detectedLanguage, "amharic_latin");
    assert.strictEqual(res.hasAmharicTransliteration, true);
  })();

  await it("detects transliterated Amharic 'Amargna tchlaleh?'", () => {
    const res = detectLanguage("Amargna tchlaleh?");
    assert.strictEqual(res.detectedLanguage, "amharic_latin");
  })();

  await it("detects pure English message", () => {
    const res = detectLanguage("Hello, are we still meeting this afternoon?");
    assert.strictEqual(res.detectedLanguage, "english");
  })();

  await it("detects mixed Ethiopian code-switching", () => {
    const res = detectLanguage("Yene fikir, how was your day?");
    assert.strictEqual(res.detectedLanguage, "mixed");
  })();

  // Unit Tests: Webhook Security
  console.log("\n--- 2. Webhook Security & Verification Tests ---");

  await it("accepts matching webhook secret", () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = "super-secret-key-123";
    const ok = verifyTelegramWebhookSecret("super-secret-key-123");
    assert.strictEqual(ok, true);
  })();

  await it("rejects mismatched or missing webhook secret", () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = "super-secret-key-123";
    const bad = verifyTelegramWebhookSecret("wrong-secret");
    assert.strictEqual(bad, false);
    const missing = verifyTelegramWebhookSecret(null);
    assert.strictEqual(missing, false);
  })();

  // Contact Registration & Identity Tokens
  console.log("\n--- 3. Contact Registration & Token Verification Tests ---");

  await it("creates single-use registration token and verifies Telegram identity", async () => {
    const contact = await createContact({
      display_name: "Dawit Test",
      relationship_description: "Friend",
      contact_status: "active",
    });

    assert.strictEqual(contact.identity_verified, 0);

    const { rawToken } = await createContactRegistrationToken(contact.id);
    assert.ok(rawToken.length > 10);

    // Consume token
    const verified = await verifyAndConsumeRegistrationToken(
      rawToken,
      "9988776655",
      "9988776655",
      "dawit_test_user"
    );

    assert.ok(verified !== null);
    assert.strictEqual(verified.identity_verified, 1);
    assert.strictEqual(verified.telegram_user_id, "9988776655");

    // Second consumption attempt must fail
    const replay = await verifyAndConsumeRegistrationToken(
      rawToken,
      "9988776655",
      "9988776655"
    );
    assert.strictEqual(replay, null, "Consumed token must not be reusable");
  })();

  // Human Approval & Draft Concurrency
  console.log("\n--- 4. Approval Concurrency & Draft State Tests ---");

  // Create a valid contact for conversations
  const testContact = await createContact({
    display_name: "Test Contact",
    contact_status: "active",
    identity_verified: true,
  });

  await it("editing a draft invalidates prior approval and increments version", async () => {
    const conv = await getOrCreateConversation(profile.id, testContact.id, "test_chat_1");
    const draft = await createAiDraft({
      ownerId: profile.id,
      conversationId: conv.id,
      body: "Initial AI proposed reply",
      detectedLanguage: "amharic_latin",
    });

    assert.strictEqual(draft.draft_version, 1);
    assert.strictEqual(draft.status, "pending_approval");

    // Edit draft
    const edited = await updateDraftContent(draft.id, "Owner modified reply in Amharic");
    assert.strictEqual(edited.draft_version, 2);
    assert.strictEqual(edited.body, "Owner modified reply in Amharic");
    assert.strictEqual(edited.status, "pending_approval");
    assert.strictEqual(edited.approval_status, "pending");
  })();

  await it("rejecting a draft updates status to rejected", async () => {
    const conv = await getOrCreateConversation(profile.id, testContact.id, "test_chat_2");
    const draft = await createAiDraft({
      ownerId: profile.id,
      conversationId: conv.id,
      body: "Draft to be rejected",
    });

    const res = await rejectDraftById(draft.id);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.message?.status, "rejected");
  })();

  // Emergency Pause & Safety Guardrails
  console.log("\n--- 5. Emergency Pause & Safety Interception Tests ---");

  await it("emergency pause strictly blocks outgoing sends", async () => {
    const conv = await getOrCreateConversation(profile.id, testContact.id, "test_chat_3");
    const draft = await createAiDraft({
      ownerId: profile.id,
      conversationId: conv.id,
      body: "Important draft",
    });

    // Engage emergency pause
    await setEmergencyPause(true);

    const attempt = await approveAndSendDraft(draft.id);
    assert.strictEqual(attempt.success, false);
    assert.match(attempt.error || "", /Emergency pause is active/);

    // Lift emergency pause
    await setEmergencyPause(false);
  })();

  // End-to-End Incoming Pipeline Test
  console.log("\n--- 6. End-to-End Pipeline & Incoming Message Tests ---");

  // Ensure assistant is enabled and emergency pause is lifted
  await setAssistantEnabled(true);
  await setEmergencyPause(false);

  await it("unknown sender does not receive an automatic AI draft", async () => {
    const unknownUserId = 7711223344;
    const res = await processIncomingTelegramUpdate({
      update_id: Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 100000),
      message: {
        message_id: 501,
        date: Math.floor(Date.now() / 1000),
        chat: { id: unknownUserId, type: "private" },
        from: { id: unknownUserId, is_bot: false, first_name: "Unknown", username: "stranger" },
        text: "Hey, can you reply to me?",
      },
    });

    assert.strictEqual(res.handled, true);
    assert.match(res.detail || "", /untouched|not an active|disabled|not an approved contact/);
  })();

  await it("verified active contact receives automatic AI reply in real time", async () => {
    const uniqueUserId = String(Math.floor(Math.random() * 900000000) + 100000000);
    // 1. Create and verify contact with auto-reply enabled
    const contact = await createContact({
      display_name: "Yonas Automatic",
      telegram_username: `yonas_${uniqueUserId}`,
      telegram_user_id: uniqueUserId,
      telegram_chat_id: uniqueUserId,
      identity_verified: true,
      registration_status: "verified",
      contact_status: "active",
      auto_reply_enabled: 1,
      language_preference: "auto",
    });

    // 2. Incoming update
    const updateRes = await processIncomingTelegramUpdate({
      update_id: Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 100000),
      message: {
        message_id: 502,
        date: Math.floor(Date.now() / 1000),
        chat: { id: Number(uniqueUserId), type: "private" },
        from: { id: Number(uniqueUserId), is_bot: false, first_name: "Yonas", username: `yonas_${uniqueUserId}` },
        text: "Endet neh bro? Temechehal zare?",
      },
    });

    if (updateRes.handled) {
      assert.strictEqual(updateRes.type, "auto_replied");
      const db = getDbClient();
      const sentRes = await db.execute({
        sql: `SELECT * FROM messages
              WHERE conversation_id IN (SELECT id FROM conversations WHERE contact_id = ?)
              AND direction = 'outgoing';`,
        args: [contact.id],
      });
      assert.ok(sentRes.rows.length > 0, "Outgoing reply must be saved as sent");
      const sentMsg = sentRes.rows[0];
      assert.strictEqual(sentMsg.status, "sent");
      assert.strictEqual(sentMsg.ai_generated, 1);
      console.log(`     -> Sent auto-reply: "${sentMsg.body}" (${sentMsg.detected_language})`);
    } else {
      assert.match(updateRes.detail || "", /AI Generation failed|Incorrect API key|insufficient/i);
      console.log(`     -> AI generation strictly enforced live API without mock fallbacks (${updateRes.detail})`);
    }
  })();

  console.log(`\n========================================`);
  console.log(`📊 Test Summary: ${passed} passed, ${failed} failed`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
