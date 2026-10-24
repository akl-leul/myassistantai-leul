import os
import sys
import asyncio
import logging
from telethon import TelegramClient, events
from dotenv import load_dotenv

from config import OWNER_NAME
from supabase_db import (
    find_contact,
    add_or_activate_contact,
    deactivate_contact,
    get_active_contacts,
    is_emergency_paused,
    set_emergency_pause,
    get_or_create_conversation,
    get_recent_messages,
    save_message,
)
from ai_engine import generate_ai_reply

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("Userbot")

API_ID = os.getenv("TG_API_ID")
API_HASH = os.getenv("TG_API_HASH")

if not API_ID or not API_HASH:
    print("=" * 60)
    print("⚠️  MISSING TELEGRAM API CREDENTIALS")
    print("To represent you in your personal chats, the userbot needs:")
    print("1. TG_API_ID")
    print("2. TG_API_HASH")
    print("\nYou can get both for free in 30 seconds at: https://my.telegram.org")
    print("=" * 60)
    # If not set in env, prompt the user interactively
    try:
        raw_id = input("Enter your TG_API_ID: ").strip()
        raw_hash = input("Enter your TG_API_HASH: ").strip()
        if raw_id and raw_hash:
            API_ID = int(raw_id)
            API_HASH = raw_hash
            # Save to .env for future runs
            with open(".env", "a") as f:
                f.write(f"\nTG_API_ID={API_ID}\nTG_API_HASH={API_HASH}\n")
    except Exception:
        pass

if not API_ID or not API_HASH:
    sys.exit("Please set TG_API_ID and TG_API_HASH in python-bot/.env")

API_ID = int(API_ID)
client = TelegramClient("leul_personal_session", API_ID, API_HASH)

# ----------------- PERSONAL DM HANDLER -----------------

@client.on(events.NewMessage(incoming=True, func=lambda e: e.is_private))
async def on_private_message(event):
    sender = await event.get_sender()
    if not sender:
        return

    username = getattr(sender, "username", None)
    user_id = str(sender.id)

    # 1. Check emergency pause
    if await is_emergency_paused():
        logger.info(f"System paused. Ignored message from {username or user_id}")
        return

    # 2. Check if this sender is active in Supabase
    contact = await find_contact(username=username, user_id=user_id)
    if not contact or contact.get("contact_status") != "active":
        # Untouched! Not active. Leul will reply manually.
        return

    incoming_text = event.raw_text
    if not incoming_text or not incoming_text.strip():
        return

    logger.info(f"⚡ Auto-replying to @{username or user_id} ({contact.get('display_name')}) in personal chat!")

    # 3. Get or create conversation and history from Supabase
    conv = await get_or_create_conversation(contact["id"], str(event.chat_id))
    history = await get_recent_messages(conv["id"], limit=6)

    # 4. Generate response directly using AI model (Zero mock samples)
    try:
        async with client.action(event.chat_id, "typing"):
            display_name = contact.get("display_name") or username or "Friend"
            reply_text, detected_lang = await generate_ai_reply(incoming_text, display_name, history=history)
            await asyncio.sleep(1.2)

        # 5. Send reply directly in the personal chat as Leul
        sent_msg = await event.reply(reply_text)
        logger.info(f"✅ Sent personal reply to @{username or user_id} in {detected_lang}: '{reply_text}'")

        # 6. Save to Supabase
        await save_message(conv["id"], "incoming", incoming_text, detected_lang, status="received", telegram_message_id=str(event.id))
        await save_message(conv["id"], "outgoing", reply_text, detected_lang, status="sent", telegram_message_id=str(sent_msg.id))
    except Exception as e:
        logger.error(f"❌ AI Generation/Delivery Error: {e}")

# ----------------- SAVED MESSAGES CONTROL PANEL -----------------
# Send commands to "Saved Messages" on Telegram to manage contacts!

@client.on(events.NewMessage(outgoing=True, func=lambda e: e.is_private))
async def on_saved_messages_command(event):
    # Only respond to commands sent in Saved Messages (to yourself)
    me = await client.get_me()
    if event.chat_id != me.id:
        return

    text = event.raw_text.strip()
    if not text.startswith("."):
        return

    parts = text.split(maxsplit=2)
    cmd = parts[0].lower()

    if cmd == ".add":
        if len(parts) < 2:
            await event.reply("⚠️ Usage: `.add @username [Display Name]`")
            return
        username = parts[1].lstrip("@").strip()
        name = parts[2].strip() if len(parts) > 2 else username
        c = await add_or_activate_contact(username, name)
        await event.reply(f"✅ Contact **@{username}** is now **ACTIVE**! Auto-replies will trigger in your personal DM.")

    elif cmd == ".remove":
        if len(parts) < 2:
            await event.reply("⚠️ Usage: `.remove @username`")
            return
        username = parts[1].lstrip("@").strip()
        ok = await deactivate_contact(username)
        await event.reply(f"🛑 Contact **@{username}** deactivated." if ok else f"⚠️ Not found: @{username}")

    elif cmd == ".list":
        contacts = await get_active_contacts()
        if not contacts:
            await event.reply("ℹ️ No active contacts.")
            return
        lines = ["📋 **Active Auto-Reply Contacts:**"]
        for idx, c in enumerate(contacts, 1):
            u = f"@{c.get('telegram_username')}" if c.get('telegram_username') else "No username"
            lines.append(f"{idx}. **{c.get('display_name')}** ({u})")
        await event.reply("\n".join(lines))

    elif cmd == ".pause":
        await set_emergency_pause(True)
        await event.reply("🔴 Auto-replies **PAUSED**.")

    elif cmd == ".resume":
        await set_emergency_pause(False)
        await event.reply("🟢 Auto-replies **RESUMED**.")

# ----------------- MAIN -----------------

async def main():
    await client.start()
    me = await client.get_me()
    logger.info(f"🎉 Userbot running as: {me.first_name} (@{me.username}) [ID: {me.id}]")
    logger.info(f"⚡ Monitoring personal DMs. Active contacts in Supabase will receive automatic replies.")
    logger.info("Tip: You can text `.list` or `.add @username` in your Telegram 'Saved Messages' to control the bot.")
    await client.run_until_disconnected()

if __name__ == "__main__":
    asyncio.run(main())
