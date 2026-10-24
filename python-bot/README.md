# Personal AI Representative — Python Userbot

Autonomous Telegram Userbot for **Leul** (`@Leul_et`).

Replies **directly from Leul's personal Telegram account in 1-on-1 private DMs**, representing Leul in the first person ("I / me") to active contacts (such as `@me_rr_ii_m`).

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

3. **High-Concurrency Multi-Chat Processing**:
   - Non-blocking parallel message processing via `asyncio.create_task`.
   - Global concurrency semaphore (`asyncio.Semaphore(25)`).
   - Per-chat sequential locks (`chat_locks`) so messages from the same contact are processed in order.
   - 1.5-second rapid message debouncing to consolidate rapid consecutive messages into a single coherent prompt.

4. **Amharic & Latin Texting Slang Detection**:
   - Native Ethiopic script (`ሰላም`, `እንዴት ነህ?`, `ምን እየሰራህ ነው?`).
   - Latin transliteration texting slang (`mn eyeserah nw`, `tadiya`, `alesh`, `behwala`, `eshi`, `alhu`).
   - English and Ethiopian mixed code-switching.

5. **Shared Cloud Database (Supabase PostgreSQL)**:
   - Shared between the Next.js Web Dashboard and this Python Userbot.
   - Adding or toggling a contact on the dashboard immediately reflects in the userbot.
   - Auto-replies and incoming messages show up in the web dashboard's `/conversations` and `/logs`.

---

## 🚀 How to Run

### Option 1: 1-Click Launch (Windows)
Double-click `start_userbot.bat` in this folder.

### Option 2: Terminal / CLI
```powershell
cd "d:\MyPersonal Bot\python-bot"
$env:PYTHONIOENCODING="utf-8"
uv run python userbot.py
```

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

---

## 💻 Web Dashboard Control

Run the Next.js web dashboard:
```powershell
cd "d:\MyPersonal Bot"
npm run dev
```
Open [http://localhost:3000](http://localhost:3000):
- **Contacts (`/contacts`)**: View and toggle auto-reply contacts.
- **Conversations (`/conversations`)**: View live message histories and send direct replies.
- **Audit Logs (`/logs`)**: Track message events and state changes.
- **Settings (`/settings`)**: Toggle assistant status and adjust personality config.
