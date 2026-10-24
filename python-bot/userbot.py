import os
import sys
import time
import asyncio
import logging
from typing import Dict, Any, Optional, List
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
    sys.exit("Please set TG_API_ID and TG_API_HASH in python-bot/.env")

API_ID = int(API_ID)
client = TelegramClient("leul_personal_session", API_ID, API_HASH)

# ----------------- MULTI-CHAT CONCURRENCY ENGINE -----------------

# Per-chat locks to prevent race conditions within the same chat
chat_locks: Dict[int, asyncio.Lock] = {}

# Pending message queues for debouncing rapid consecutive messages from the same user
chat_pending_buffers: Dict[int, List[str]] = {}

# Active contacts in-memory cache for 0ms lookup latency
cached_contacts: List[Dict[str, Any]] = []
last_cache_refresh = 0.0
CACHE_TTL = 20.0  # seconds

# Global concurrency semaphore (handles up to 25 parallel chats simultaneously)
chat_semaphore = asyncio.Semaphore(25)

def get_chat_lock(chat_id: int) -> asyncio.Lock:
    if chat_id not in chat_locks:
        chat_locks[chat_id] = asyncio.Lock()
    return chat_locks[chat_id]

async def get_active_contacts_cached() -> List[Dict[str, Any]]:
    global cached_contacts, last_cache_refresh
    now = time.time()
    if now - last_cache_refresh > CACHE_TTL or not cached_contacts:
        try:
            cached_contacts = await get_active_contacts()
            last_cache_refresh = now
        except Exception as e:
            logger.warning(f"Failed to refresh contacts cache: {e}")
    return cached_contacts

def invalidate_cache():
    global last_cache_refresh
    last_cache_refresh = 0.0

async def resolve_active_contact(username: Optional[str], user_id: str) -> Optional[Dict[str, Any]]:
    contacts = await get_active_contacts_cached()
    clean_user = username.lstrip("@").lower() if username else None

    for c in contacts:
        if c.get("contact_status") != "active":
            continue
        c_user = c.get("telegram_username", "").lstrip("@").lower() if c.get("telegram_username") else None
        c_id = str(c.get("telegram_user_id")) if c.get("telegram_user_id") else None

        if clean_user and c_user and clean_user == c_user:
            return c
        if c_id and c_id == str(user_id):
            return c

    # Fallback to direct DB query if newly added
    return await find_contact(username=username, user_id=user_id)

# ----------------- PARALLEL MESSAGE PROCESSOR -----------------

async def process_chat(chat_id: int, sender_username: Optional[str], sender_id: str, initial_text: str, event_id: int):
    async with chat_semaphore:
        lock = get_chat_lock(chat_id)
        async with lock:
            # 1. Check emergency pause
            if await is_emergency_paused():
                logger.info(f"System paused. Ignored message from {sender_username or sender_id}")
                return

            # 2. Check if contact is active
            contact = await resolve_active_contact(sender_username, sender_id)
            if not contact or contact.get("contact_status") != "active":
                return

            # 3. Buffer and debounce: collect rapid consecutive messages (e.g., if user sent 2-3 messages in 1.5s)
            if chat_id not in chat_pending_buffers:
                chat_pending_buffers[chat_id] = []
            chat_pending_buffers[chat_id].append(initial_text)

            # Wait briefly to catch any immediate follow-up message
            await asyncio.sleep(1.5)

            # Combine all buffered lines
            lines = chat_pending_buffers.pop(chat_id, [initial_text])
            combined_text = "\n".join(lines).strip()
            if not combined_text:
                return

            logger.info(f"⚡ [Concurrent Worker] Processing chat {chat_id} (@{sender_username or sender_id}): '{combined_text}'")

            try:
                # 4. Fetch conversation context from Supabase in parallel
                conv = await get_or_create_conversation(contact["id"], str(chat_id))
                history = await get_recent_messages(conv["id"], limit=6)

                # 5. Show typing action while generating response
                async with client.action(chat_id, "typing"):
                    display_name = contact.get("display_name") or sender_username or "Friend"
                    reply_text, detected_lang = await generate_ai_reply(combined_text, display_name, history=history)

                # 6. Send reply directly in the personal DM as Leul
                sent_msg = await client.send_message(chat_id, reply_text)
                logger.info(f"✅ [Sent to {sender_username or sender_id}] ({detected_lang}): '{reply_text}'")

                # 7. Persist to Supabase asynchronously
                asyncio.create_task(save_message(conv["id"], "incoming", combined_text, detected_lang, status="received", telegram_message_id=str(event_id)))
                asyncio.create_task(save_message(conv["id"], "outgoing", reply_text, detected_lang, status="sent", telegram_message_id=str(sent_msg.id)))

            except Exception as e:
                logger.error(f"❌ Error in chat {chat_id}: {e}")

# ----------------- EVENT DISPATCHER (NON-BLOCKING) -----------------

@client.on(events.NewMessage(incoming=True, func=lambda e: e.is_private))
async def on_private_message(event):
    sender = await event.get_sender()
    if not sender:
        return

    username = getattr(sender, "username", None)
    user_id = str(sender.id)
    text = event.raw_text

    if not text or not text.strip():
        return

    # Non-blocking parallel dispatch: Spawns an independent asyncio task per chat!
    # Multiple different users messaging at the same time are handled concurrently!
    asyncio.create_task(process_chat(
        chat_id=event.chat_id,
        sender_username=username,
        sender_id=user_id,
        initial_text=text,
        event_id=event.id
    ))

# ----------------- SAVED MESSAGES CONTROL PANEL -----------------

@client.on(events.NewMessage(outgoing=True, func=lambda e: e.is_private))
async def on_saved_messages_command(event):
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
        invalidate_cache()
        await event.reply(f"✅ Contact **@{username}** is now **ACTIVE**! Auto-replies will trigger in your personal DM.")

    elif cmd == ".remove":
        if len(parts) < 2:
            await event.reply("⚠️ Usage: `.remove @username`")
            return
        username = parts[1].lstrip("@").strip()
        ok = await deactivate_contact(username)
        invalidate_cache()
        await event.reply(f"🛑 Contact **@{username}** deactivated." if ok else f"⚠️ Not found: @{username}")

    elif cmd == ".list":
        contacts = await get_active_contacts()
        invalidate_cache()
        if not contacts:
            await event.reply("ℹ️ No active contacts in Supabase.")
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
    logger.info(f"⚡ MULTI-CHAT ENGINE ACTIVE: Ready to handle up to 25 parallel chats simultaneously!")
    logger.info("Tip: Text `.list` or `.add @username` in your Telegram 'Saved Messages' to manage contacts.")
    await client.run_until_disconnected()

if __name__ == "__main__":
    asyncio.run(main())
