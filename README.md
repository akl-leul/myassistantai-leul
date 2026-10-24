# Personal AI Representative — Telegram Edition

> Production-ready personal AI communication platform representing **Leul** on Telegram via the official Bot API.
> **Core principle:** The owner controls every outgoing message. All conversational replies require explicit human approval.

---

## 🌟 Key Features

1. **Telegram Bot Integration via Official Bot API (`@aileulbot` / ID: `8667615310`)**
   - Uses official Telegram Bot API over HTTPS.
   - Zero unofficial user-account scraping or unauthorized MTProto sessions.
   - Dual reception: Production HTTPS Webhooks (`/api/webhooks/telegram`) and local development Poller (`/api/telegram/poll`).

2. **Dual-Channel Human Approval Workflow**
   - **Interactive Telegram Bot Approval:** When a message arrives, the bot notifies the owner directly on Telegram with inline buttons:
     - `[✅ Approve & Send]` — Atomically sends approved reply to the contact.
     - `[❌ Reject]` — Drops the draft.
     - `[🔄 Regenerate]` — Requests a new proposed AI draft.
     - `[🌐 Open Dashboard]` — Direct link to the web interface.
   - **Private Next.js Web Dashboard:** Central screen at `/approvals` with inline draft editor, language indicator, history preview, and full conversation inbox.

3. **Amharic & Ethiopian Conversational Intelligence**
   - **Ethiopic Script:** Full support for Fidel characters (e.g. `እንዴት ነህ?`, `ሰላም ነው?`).
   - **Latin Amharic Transliteration:** Recognizes informal phonetic variants without rigid dictionary matching (e.g. `Endet neh?`, `Min new?`, `Eshi`, `Amargna tchlaleh?`, `Ayzohe`).
   - **English & Mixed Code-Switching:** Seamlessly switches between English and Ethiopian slang (e.g. `Yene fikir, how was your day?`).
   - **Anti-Fabrication Guardrail:** Strict prohibition against inventing personal commitments, scheduling meetings, or making promises on behalf of Leul.

4. **Zero-Friction Database Architecture**
   - **Default Engine:** Embedded LibSQL/SQLite (`data/app.db`) — runs immediately with zero external account creation or Supabase credentials required.
   - **Supabase PostgreSQL Compatibility:** Complete migration script included (`migrations/001_init.sql`) with Row-Level Security (RLS) policies.

5. **Security & Human Control**
   - **Global ON/OFF Switch:** Instant enable/disable of draft generation.
   - **Emergency Pause Switch:** Immediate server-side interceptor preventing all outgoing sends, even for previously approved drafts.
   - **Version Concurrency:** Modifying draft text automatically bumps version (`v1` → `v2`) and invalidates any prior approval.
   - **Tamper-Evident Audit Logging:** Every AI generation, edit, approval, and delivery is logged with actor attribution.

---

## 🏗️ Project Architecture

```
├── migrations/
│   └── 001_init.sql            # Supabase PostgreSQL schema with RLS
├── src/
│   ├── app/
│   │   ├── api/                # Next.js App Router Route Handlers
│   │   │   ├── ai/test/        # AI Sandbox simulation endpoint
│   │   │   ├── assistant/      # Settings, emergency pause & resume
│   │   │   ├── contacts/       # Contact CRUD & registration tokens
│   │   │   ├── conversations/  # Conversation history & direct messaging
│   │   │   ├── drafts/         # Approve, edit, regenerate, reject
│   │   │   ├── health/         # System health monitor
│   │   │   ├── logs/           # Tamper-evident audit logs
│   │   │   ├── telegram/       # Bot status, webhook registration, polling
│   │   │   └── webhooks/       # Telegram HTTPS webhook receiver
│   │   ├── approvals/          # Central Pending Approvals screen
│   │   ├── contacts/           # Contact management & single-use invite links
│   │   ├── conversations/      # Full chat history & composer
│   │   ├── integrations/       # Telegram Bot & Webhook diagnostics
│   │   ├── language/           # Amharic & Transliteration rules
│   │   ├── logs/               # Activity audit logs
│   │   ├── personality/        # AI persona tuning & interactive sandbox
│   │   ├── settings/           # Emergency pause, ON/OFF, data export
│   │   ├── layout.tsx          # Root layout
│   │   ├── page.tsx            # Main Overview dashboard
│   │   └── client-shell.tsx    # Responsive navigation & real-time badge sync
│   ├── components/             # Reusable UI components
│   │   ├── draft-card.tsx      # Interactive approval card with inline edit
│   │   ├── header.tsx          # Global controls, Emergency Pause & Sync
│   │   ├── language-badge.tsx  # Script & language visual indicator
│   │   └── sidebar.tsx         # Navigation sidebar with pending counts
│   └── lib/
│       ├── ai/                 # AI service abstraction & Amharic detector
│       ├── db/                 # Embedded DB client, schema & repository
│       ├── pipeline/           # Message processing & approval pipeline
│       └── telegram/           # Official Telegram Bot API HTTPS client
└── tests/
    └── run-tests.ts            # Unit, integration & E2E automated test suite
```

---

## 🚀 Getting Started Locally

### 1. Prerequisites
- Node.js 18+ (tested on Node 26)
- npm

### 2. Environment Setup
The `.env.local` file is already configured with your verified bot credentials:

```bash
# Telegram Bot Configuration (@aileulbot)
TELEGRAM_BOT_TOKEN=8667615310:AAEArQM6ZTA9k-5-jXR6wJbODOq-Fk785rg
TELEGRAM_WEBHOOK_SECRET=telegram-secret-repr-key-2026-prod

# Optional: Add your personal Telegram user ID to receive approval alerts directly on Telegram
TELEGRAM_OWNER_CHAT_ID=

# AI Provider (OpenAI GPT-4o-mini default, with automatic Amharic fallback)
AI_PROVIDER=openai
AI_MODEL=gpt-4o-mini
OPENAI_API_KEY=your_openai_key_here

# Embedded Database (Zero external config needed)
DATABASE_URL=file:data/app.db
```

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Syncing Telegram in Local Development
When testing on localhost without an HTTPS public tunnel:
1. Open the web dashboard.
2. Click the **Sync Bot** button in the top navigation bar (or call `POST /api/telegram/poll`).
3. The server securely fetches pending messages from `@aileulbot`, processes Amharic/English conversations, and generates drafts in the Pending Approvals queue.

---

## 🧪 Running Automated Tests

Run the full automated test suite verifying language detection, token security, emergency pause, draft concurrency, and pipeline execution:

```bash
npm test
```

### Test Suite Results:
```
--- 1. Amharic & Language Detection Unit Tests ---
  ✅ PASS: detects Amharic in Ethiopic script
  ✅ PASS: detects Latin transliterated Amharic (e.g. 'Endet neh?')
  ✅ PASS: detects transliterated Amharic 'Amargna tchlaleh?'
  ✅ PASS: detects pure English message
  ✅ PASS: detects mixed Ethiopian code-switching

--- 2. Webhook Security & Verification Tests ---
  ✅ PASS: accepts matching webhook secret
  ✅ PASS: rejects mismatched or missing webhook secret

--- 3. Contact Registration & Token Verification Tests ---
  ✅ PASS: creates single-use registration token and verifies Telegram identity

--- 4. Approval Concurrency & Draft State Tests ---
  ✅ PASS: editing a draft invalidates prior approval and increments version
  ✅ PASS: rejecting a draft updates status to rejected

--- 5. Emergency Pause & Safety Interception Tests ---
  ✅ PASS: emergency pause strictly blocks outgoing sends

--- 6. End-to-End Pipeline & Incoming Message Tests ---
  ✅ PASS: unknown sender does not receive an automatic AI draft
  ✅ PASS: verified contact incoming Amharic message triggers AI draft in pending_approval

========================================
📊 Test Summary: 13 passed, 0 failed
========================================
```

---

## 🚢 Deploying to Vercel

1. Push this repository to GitHub or import it into Vercel.
2. In the Vercel Project Settings, add the environment variables:
   - `TELEGRAM_BOT_TOKEN`: `8667615310:AAEArQM6ZTA9k-5-jXR6wJbODOq-Fk785rg`
   - `TELEGRAM_WEBHOOK_SECRET`: A secure random secret string.
   - `TELEGRAM_OWNER_CHAT_ID`: Your Telegram numeric chat ID.
   - `OPENAI_API_KEY`: Your OpenAI API key.
   - `DATABASE_URL`: `file:/tmp/app.db` (or your remote Turso/PostgreSQL/Supabase connection string).
3. Once deployed, open the **Integrations** page on your deployed site (`https://your-domain.vercel.app/integrations`).
4. Click **Register Webhook** to point Telegram's HTTPS webhook directly to `https://your-domain.vercel.app/api/webhooks/telegram`.
5. Telegram is now live 24/7!

---

## 📱 Contact Registration Workflow

1. Navigate to **Contacts** (`/contacts`).
2. Add a contact (e.g., "Abebe Kebede").
3. Click **Invite Link** to generate a single-use expiring link:
   `https://t.me/aileulbot?start=<SECURE_TOKEN>`
4. Send the link to your contact on Telegram.
5. When they click Start, the bot securely binds their numeric Telegram ID to the contact and activates them for AI-assisted communication!
#   m y a s s i s t a n t a i - l e u l  
 