import os
import sys
import time
import asyncio
import logging
import re
import random
import base64
from typing import Dict, Any, Optional, List
from telethon import TelegramClient, events
from telethon.sessions import StringSession
from telethon.tl.functions.messages import GetStickersRequest
from telethon.tl.types import DocumentAttributeSticker, DocumentAttributeAnimated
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
from health_server import run_health_server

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
TG_SESSION_STRING = os.getenv("TG_SESSION_STRING", "").strip()
session_target = StringSession(TG_SESSION_STRING) if TG_SESSION_STRING else "leul_personal_session"
client = TelegramClient(session_target, API_ID, API_HASH)

# ----------------- MEDIA & STICKER UTILITIES -----------------

STICKER_CACHE: Dict[str, List[Any]] = {}

async def get_sticker_for_emoji(tg_client: TelegramClient, emoticon: str) -> Optional[Any]:
    clean_emoji = emoticon.strip()
    if clean_emoji in STICKER_CACHE and STICKER_CACHE[clean_emoji]:
        return random.choice(STICKER_CACHE[clean_emoji])

    try:
        res = await tg_client(GetStickersRequest(emoticon=clean_emoji, hash=0))
        stickers = getattr(res, "stickers", [])
        if stickers:
            STICKER_CACHE[clean_emoji] = stickers[:15]
            return random.choice(STICKER_CACHE[clean_emoji])
    except Exception as e:
        logger.warning(f"Error fetching stickers for '{clean_emoji}': {e}")

    # Fallback to thumbs up if specific emoji sticker not found
    if clean_emoji != "👍":
        return await get_sticker_for_emoji(tg_client, "👍")
    return None

EMOJI_REGEX = re.compile(
    r"^[\s\U00010000-\U0010ffff\u2600-\u27bf\u2300-\u23ff\u2b50\u200d\ufe0f]+$"
)

def is_pure_emoji(text: str) -> bool:
    if not text or not text.strip():
        return False
    return bool(EMOJI_REGEX.match(text.strip()))

async def send_smart_reply(
    tg_client: TelegramClient,
    chat_id: int,
    reply_text: str,
    reply_to_id: int,
    incoming_media_type: str = "text"
) -> tuple[Any, str]:
    """
    Sends a message quote-replying directly to the specific incoming message.
    Supports native Telegram stickers, Tenor GIFs via @gif, emojis, and text.
    Returns: (sent_telethon_message, final_saved_body)
    """
    # 1. Check if AI used [STICKER: <emoji>]
    sticker_match = re.search(r'\[STICKER:\s*([^\]]+)\]', reply_text, re.IGNORECASE)
    if sticker_match:
        emoji_target = sticker_match.group(1).strip()
        cleaned_text = reply_text.replace(sticker_match.group(0), "").strip()
        sticker_doc = await get_sticker_for_emoji(tg_client, emoji_target)
        if sticker_doc:
            sent_msg = await tg_client.send_file(chat_id, sticker_doc, reply_to=reply_to_id)
            if cleaned_text:
                await tg_client.send_message(chat_id, cleaned_text, reply_to=reply_to_id)
            saved_body = f"[Sticker: {emoji_target}] {cleaned_text}".strip()
            return sent_msg, saved_body
        else:
            fallback_text = f"{emoji_target} {cleaned_text}".strip()
            sent_msg = await tg_client.send_message(chat_id, fallback_text, reply_to=reply_to_id)
            return sent_msg, fallback_text

    # 2. Check if AI used [GIF: <query>]
    gif_match = re.search(r'\[GIF:\s*([^\]]+)\]', reply_text, re.IGNORECASE)
    if gif_match:
        gif_query = gif_match.group(1).strip()
        cleaned_text = reply_text.replace(gif_match.group(0), "").strip()
        try:
            gif_results = await tg_client.inline_query("@gif", gif_query)
            if gif_results:
                sent_msg = await gif_results[0].click(chat_id, reply_to=reply_to_id, hide_via=True)
                if cleaned_text:
                    await tg_client.send_message(chat_id, cleaned_text, reply_to=reply_to_id)
                saved_body = f"[GIF: {gif_query}] {cleaned_text}".strip()
                return sent_msg, saved_body
        except Exception as e:
            logger.warning(f"Failed to send GIF query '{gif_query}': {e}")
        # Fallback if GIF lookup fails
        if cleaned_text:
            sent_msg = await tg_client.send_message(chat_id, cleaned_text, reply_to=reply_to_id)
            return sent_msg, cleaned_text

    # 3. If contact sent a STICKER and the AI replied with a pure emoji (e.g. 😂 or ❤️),
    # send a matching native Telegram sticker!
    if incoming_media_type == "sticker" and is_pure_emoji(reply_text) and len(reply_text.strip()) <= 4:
        emoji_target = reply_text.strip()[0]
        sticker_doc = await get_sticker_for_emoji(tg_client, emoji_target)
        if sticker_doc:
            sent_msg = await tg_client.send_file(chat_id, sticker_doc, reply_to=reply_to_id)
            return sent_msg, f"[Sticker: {emoji_target}]"

    # 4. Standard text/emoji message quote-replying directly to the specific message
    sent_msg = await tg_client.send_message(chat_id, reply_text, reply_to=reply_to_id)
    return sent_msg, reply_text

# ----------------- MULTI-CHAT CONCURRENCY ENGINE -----------------

# Per-chat locks to prevent race conditions within the same chat
chat_locks: Dict[int, asyncio.Lock] = {}

# Pending message queues for debouncing rapid consecutive messages from the same user
chat_pending_buffers: Dict[int, List[Dict[str, Any]]] = {}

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

async def get_active_contacts_cached(force_refresh: bool = False) -> List[Dict[str, Any]]:
    global cached_contacts, last_cache_refresh
    now = time.time()
    if force_refresh or now - last_cache_refresh > CACHE_TTL or not cached_contacts:
        try:
            fresh = await get_active_contacts()
            if fresh:
                cached_contacts = fresh
                last_cache_refresh = now
            elif not cached_contacts:
                cached_contacts = []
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

async def process_chat(
    chat_id: int,
    sender_username: Optional[str],
    sender_id: str,
    initial_text: str,
    event_id: int,
    media_type: str = "text",
    image_base64: Optional[str] = None
):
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

            item = {
                "text": initial_text,
                "media_type": media_type,
                "image_base64": image_base64,
                "event_id": event_id,
            }
            chat_pending_buffers[chat_id].append(item)

            # Wait briefly to catch any immediate follow-up message
            await asyncio.sleep(1.5)

            # Combine all buffered lines
            buffered = chat_pending_buffers.pop(chat_id, [item])
            lines = [b["text"] for b in buffered if b.get("text")]
            combined_text = "\n".join(lines).strip()
            latest_event_id = buffered[-1]["event_id"]
            effective_media = buffered[-1]["media_type"]
            img_b64 = next((b["image_base64"] for b in reversed(buffered) if b.get("image_base64")), None)

            if not combined_text and not img_b64:
                return

            logger.info(f"⚡ [Concurrent Worker] Processing chat {chat_id} (@{sender_username or sender_id}) [{effective_media}]: '{combined_text}'")

            try:
                # 4. Fetch conversation context from Supabase in parallel
                conv = await get_or_create_conversation(contact["id"], str(chat_id))
                history = await get_recent_messages(conv["id"], limit=6)

                # 5. Show typing action while generating response
                async with client.action(chat_id, "typing"):
                    display_name = contact.get("display_name") or sender_username or "Friend"
                    reply_text, detected_lang = await generate_ai_reply(
                        combined_text,
                        contact_name=display_name,
                        history=history,
                        image_base64=img_b64,
                        media_type=effective_media
                    )

                # 6. Send reply directly in the personal DM as Leul quoting the specific incoming message
                sent_msg, saved_body = await send_smart_reply(
                    client,
                    chat_id,
                    reply_text,
                    reply_to_id=latest_event_id,
                    incoming_media_type=effective_media
                )
                logger.info(f"✅ [Sent Quote-Reply to {sender_username or sender_id}] ({detected_lang}): '{saved_body}'")

                # 7. Persist to Supabase asynchronously
                asyncio.create_task(save_message(conv["id"], "incoming", combined_text, detected_lang, status="received", telegram_message_id=str(latest_event_id)))
                asyncio.create_task(save_message(conv["id"], "outgoing", saved_body, detected_lang, status="sent", telegram_message_id=str(sent_msg.id)))

            except Exception as e:
                logger.error(f"❌ Error in chat {chat_id}: {e}", exc_info=True)

# ----------------- EVENT DISPATCHER (NON-BLOCKING) -----------------

@client.on(events.NewMessage(incoming=True, func=lambda e: e.is_private))
async def on_private_message(event):
    sender = await event.get_sender()
    if not sender:
        return

    me = await client.get_me()
    if sender.id == me.id:
        return

    username = getattr(sender, "username", None)
    user_id = str(sender.id)
    raw_text = event.raw_text or ""
    prompt_text = raw_text.strip()
    media_type = "text"
    image_base64 = None

    # 1. Sticker Detection
    if event.sticker:
        media_type = "sticker"
        sticker_emoji = event.file.emoji if event.file else "👍"
        if not sticker_emoji and getattr(event, "media", None) and getattr(event.media, "document", None):
            for attr in event.media.document.attributes:
                if isinstance(attr, DocumentAttributeSticker):
                    sticker_emoji = attr.alt
        sticker_emoji = sticker_emoji or "👍"
        prompt_text = f"[Sticker: {sticker_emoji}]" if not raw_text else f"[Sticker: {sticker_emoji}] {raw_text}"

    # 2. Photo Detection (Multimodal)
    elif event.photo:
        media_type = "photo"
        try:
            photo_bytes = await event.download_media(file=bytes)
            if photo_bytes and len(photo_bytes) > 0:
                image_base64 = base64.b64encode(photo_bytes).decode("utf-8")
        except Exception as e:
            logger.warning(f"Could not download photo: {e}")
        prompt_text = "[Photo]" if not raw_text else f"[Photo]: {raw_text}"

    # 3. GIF Detection
    elif event.gif or (event.document and getattr(event.document, "mime_type", "").startswith("video/") and any(isinstance(a, DocumentAttributeAnimated) for a in getattr(event.document, "attributes", []))):
        media_type = "gif"
        prompt_text = "[GIF]" if not raw_text else f"[GIF]: {raw_text}"

    # 4. Pure Emoji Detection
    elif is_pure_emoji(raw_text):
        media_type = "emoji"
        prompt_text = raw_text.strip()

    # Drop only if completely empty (neither text nor media)
    if not prompt_text and not image_base64:
        return

    # Non-blocking parallel dispatch: Spawns an independent asyncio task per chat!
    asyncio.create_task(process_chat(
        chat_id=event.chat_id,
        sender_username=username,
        sender_id=user_id,
        initial_text=prompt_text,
        event_id=event.id,
        media_type=media_type,
        image_base64=image_base64,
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

    try:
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
            contacts = await get_active_contacts_cached(force_refresh=True)
            if not contacts:
                await event.reply("ℹ️ No active contacts in Supabase (or connection timeout). Text `.add @username` to add one.")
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

    except Exception as e:
        logger.error(f"Error executing command '{text}': {e}", exc_info=True)
        await event.reply(f"⚠️ Network error while executing command. Please try again in a few seconds.")

# ----------------- MAIN -----------------

async def main():
    # 1. Start background HTTP health check server for 24/7 cloud deployments (Render, Railway, Koyeb, Docker)
    port = int(os.getenv("PORT", "8080"))
    await run_health_server(port)

    # 2. Connect Telegram Client
    await client.start()
    me = await client.get_me()
    logger.info(f"🎉 Userbot running as: {me.first_name} (@{me.username}) [ID: {me.id}]")
    logger.info(f"⚡ MULTI-CHAT ENGINE ACTIVE: Ready to handle up to 25 parallel chats simultaneously!")
    logger.info("⚡ MEDIA ENGINE ACTIVE: Reads & replies to Stickers, Photos, Emojis, and GIFs with direct quote-replies!")
    logger.info("Tip: Text `.list` or `.add @username` in your Telegram 'Saved Messages' to manage contacts.")
    await client.run_until_disconnected()

if __name__ == "__main__":
    asyncio.run(main())
