# Personal AI Representative — Python Userbot

Autonomous Telegram Userbot for **Leul** (`@Leul_et`).

Replies **directly from Leul's personal Telegram account in 1-on-1 private DMs**, representing Leul in the first person ("I / me / እኔ") to active contacts (such as `@me_rr_ii_m`).

---

## 🌟 Key Highlights

1. **100% Personal DMs (Zero Bot Requirement)**:
   - Responds directly as Leul in your existing 1-on-1 chats.
   - The contact never talks to a bot, never sees a bot handle, and needs no `/start` command or token link.
   - Non-active contacts remain untouched for you to answer manually.

2. **Dual-Model Live AI Engine**:
   - **Primary**: Google Gemini 3.5 (`gemini-3.5-flash-lite`).
   - **Secondary / Failover**: OpenRouter GPT-4o-mini (`openai/gpt-4o-mini`).
   - **Zero Mock Data**: 100% generated live by LLM intelligence.

3. **Multimodal Reading & Smart Media Dispatch**:
   - **Quote-Replies**: Every response directly quotes the incoming message with Telegram's native quote bar.
   - **Stickers**: Reads sticker emotions and responds with native Telegram animated/static stickers.
   - **Photos (Vision)**: Downloads and passes photos to Gemini/OpenRouter multimodal vision so the AI literally sees what is in the photo.
   - **GIFs**: Reads GIFs and responds with Tenor GIFs via `@gif`.
   - **Emojis**: Detects pure emoji messages and responds with matching emojis.

4. **Multi-Chat Concurrency**:
   - Up to 25 parallel chats handled simultaneously with `asyncio.Semaphore(25)`.
   - 1.5-second rapid debouncing.

5. **24/7 Always-Active Cloud Architecture**:
   - **`TG_SESSION_STRING`**: Pre-authenticated session string stored in `.env`. Requires zero local `.session` files, so it can boot instantly in any cloud container without asking for a phone login!
   - **Embedded HTTP Health Server**: Listens on port `8080` (or `$PORT`) to satisfy cloud health check requirements on Render, Railway, Koyeb, and Fly.io.

---

## ☁️ How to Keep It Always Active 24/7

### 1. The Web Dashboard on Vercel
Deploy the root repository to [Vercel](https://vercel.com):
- Framework preset: **Next.js**
- Environment Variables to add in Vercel project settings:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `OPENAI_API_KEY`
  - `TELEGRAM_BOT_TOKEN`
  - `TELEGRAM_OWNER_CHAT_ID`

---

### 2. The Python Userbot 24/7 Cloud Hosting (Free & Instant)

Because Vercel is a serverless platform that spins down after web requests, the Python MTProto Userbot runs on a 24/7 cloud container host:

#### Option A: Railway (Recommended — 2-Minute Setup)
1. Go to [railway.app](https://railway.app) and sign in with GitHub.
2. Click **New Project** -> **Deploy from GitHub repo** -> Select `myassistantai-leul`.
3. In settings, set **Root Directory** to `/python-bot`.
4. Add these Environment Variables from `python-bot/.env`:
   - `TG_API_ID`
   - `TG_API_HASH`
   - `TG_SESSION_STRING` *(Already generated in your `python-bot/.env`)*
   - `GEMINI_API_KEY`
   - `OPENROUTER_API_KEY`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Click **Deploy**! Railway builds the included `Dockerfile` and runs your Userbot 24/7 continuously!

#### Option B: Render (Free Web Service)
1. Go to [render.com](https://render.com) and click **New** -> **Web Service**.
2. Connect your repository `myassistantai-leul`.
3. Set **Root Directory** to `python-bot`.
4. Set **Build Command** to `pip install -r requirements.txt`.
5. Set **Start Command** to `python userbot.py`.
6. Add the environment variables above and deploy! The embedded HTTP server on port 8080 keeps it alive.

#### Option C: Run 24/7 Silently in the Background on your PC
If you prefer running on your Windows machine without keeping a console window open:
- Double-click [`start_background.vbs`](start_background.vbs).
- It runs the userbot silently in the background 24/7 without opening any terminal window!

---

## 📱 In-Telegram Management (Saved Messages)

Send any of these commands to your own **"Saved Messages"** chat in Telegram:

| Command | Action |
|---|---|
| `.list` | List all active contacts receiving auto-replies |
| `.add @username [Display Name]` | Add and activate a contact immediately |
| `.remove @username` | Deactivate auto-replies for a contact |
| `.pause` | Emergency stop — pause all auto-replies |
| `.resume` | Resume auto-replies |
