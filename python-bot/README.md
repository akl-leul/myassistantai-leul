# Personal AI Representative — Python Edition

Autonomous Telegram AI Assistant for **Leul** (`@aileulbot`).

## Features
- **Direct Private Chat Replies**: Users simply message the bot in a private chat; no invitation tokens, no invitation codes, no `/start` requirement!
- **Selective Auto-Reply**: Only contacts registered as `active` in your Supabase database receive auto-replies.
- **Secretary Mode (Zero Introductions)**: Never introduces itself as a bot or AI. Responds organically, directly, and warmly.
- **Language Detection**: Automatically adapts to Amharic (Ethiopic script), Latin transliterated Amharic (*"Selam bro endet neh?"*), English, and mixed language.
- **Supabase Cloud Persistence**: Conversations, active contacts, and messages are synchronized with your Supabase database.
- **Owner Control from Telegram**: Send commands directly from your account (`6335370752`) to manage contacts on the fly:
  - `/menu` or `/start` — Open control panel
  - `/add @username [Display Name]` — Add/activate a contact immediately
  - `/list` — View all active auto-reply contacts
  - `/remove @username` — Deactivate a contact
  - `/pause` / `/resume` — Emergency killswitch
  - `/status` — View bot health

## How to Run

### Option 1: Double-click `run.bat`
Just double-click `run.bat` in this folder.

### Option 2: Command Line
```bash
cd python-bot
uv run python bot.py
```
