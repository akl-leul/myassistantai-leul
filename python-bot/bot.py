import asyncio
import logging
import sys
from aiogram import Bot, Dispatcher, F, types
from aiogram.filters import Command
from aiogram.enums import ChatAction

from config import TELEGRAM_BOT_TOKEN, TELEGRAM_OWNER_CHAT_ID, OWNER_NAME
from supabase_db import (
    is_emergency_paused,
    set_emergency_pause,
    find_contact,
    add_or_activate_contact,
    deactivate_contact,
    get_active_contacts,
    get_or_create_conversation,
    save_message,
)
from ai_engine import generate_ai_reply

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("PersonalAI")

bot = Bot(token=TELEGRAM_BOT_TOKEN)
dp = Dispatcher()

# ----------------- OWNER COMMANDS -----------------

def is_owner(user_id: int) -> bool:
    return str(user_id) == str(TELEGRAM_OWNER_CHAT_ID)

@dp.message(F.chat.type == "private", Command("start", "help", "menu"))
async def cmd_owner_menu(message: types.Message):
    if not is_owner(message.from_user.id):
        # Non-owner /start is treated as a normal conversation message
        await handle_contact_message(message)
        return

    paused = await is_emergency_paused()
    status_text = "🔴 EMERGENCY PAUSED" if paused else "🟢 ACTIVE & MONITORING"

    menu = (
        f"👑 *{OWNER_NAME}'s AI Representative Control Panel*\n\n"
        f"Bot Status: {status_text}\n\n"
        f"*Quick Commands:*\n"
        f"➕ `/add <username>` — Add an active contact for auto-reply\n"
        f"📋 `/list` — View all active auto-reply contacts\n"
        f"➖ `/remove <username>` — Deactivate auto-reply for a user\n"
        f"⏸ `/pause` — Immediately halt all outgoing auto-replies\n"
        f"▶️ `/resume` — Re-enable auto-replies\n"
        f"ℹ️ `/status` — View connection and Supabase health\n\n"
        f"_All chats between active contacts and you are answered 100% automatically in Secretary Mode with zero bot introductions!_"
    )
    await message.answer(menu, parse_mode="Markdown")

@dp.message(F.chat.type == "private", Command("add"))
async def cmd_add_contact(message: types.Message):
    if not is_owner(message.from_user.id):
        return

    parts = message.text.split(maxsplit=2)
    if len(parts) < 2:
        await message.answer("⚠️ Usage: `/add <username>` (e.g. `/add abebe_run` or `/add @abebe_run Abebe Bikila`)", parse_mode="Markdown")
        return

    username = parts[1].lstrip("@").strip()
    display_name = parts[2].strip() if len(parts) > 2 else username

    contact = await add_or_activate_contact(username, display_name)
    await message.answer(
        f"✅ Contact *@{contact.get('telegram_username', username)}* ({contact.get('display_name', display_name)}) is now *ACTIVE* in Supabase!\n\n"
        f"⚡ All incoming messages from @{username} will be replied to automatically with zero manual approval.",
        parse_mode="Markdown"
    )

@dp.message(F.chat.type == "private", Command("list"))
async def cmd_list_contacts(message: types.Message):
    if not is_owner(message.from_user.id):
        return

    contacts = await get_active_contacts()
    if not contacts:
        await message.answer("ℹ️ No active contacts in Supabase. Add one with `/add <username>`.", parse_mode="Markdown")
        return

    lines = ["📋 *Active Auto-Reply Contacts:*"]
    for idx, c in enumerate(contacts, 1):
        u = f"@{c.get('telegram_username')}" if c.get('telegram_username') else "No username"
        lines.append(f"{idx}. *{c.get('display_name')}* ({u}) — `active`")

    lines.append("\n_To deactivate a contact, use:_ `/remove <username>`")
    await message.answer("\n".join(lines), parse_mode="Markdown")

@dp.message(F.chat.type == "private", Command("remove"))
async def cmd_remove_contact(message: types.Message):
    if not is_owner(message.from_user.id):
        return

    parts = message.text.split(maxsplit=1)
    if len(parts) < 2:
        await message.answer("⚠️ Usage: `/remove <username>` (e.g. `/remove abebe_run`)", parse_mode="Markdown")
        return

    username = parts[1].lstrip("@").strip()
    ok = await deactivate_contact(username)
    if ok:
        await message.answer(f"🛑 Contact *@{username}* has been deactivated.", parse_mode="Markdown")
    else:
        await message.answer(f"⚠️ Contact *@{username}* was not found in Supabase.", parse_mode="Markdown")

@dp.message(F.chat.type == "private", Command("pause"))
async def cmd_pause(message: types.Message):
    if not is_owner(message.from_user.id):
        return
    await set_emergency_pause(True)
    await message.answer("🔴 Emergency Pause *ENABLED*. All auto-replies are paused immediately.", parse_mode="Markdown")

@dp.message(F.chat.type == "private", Command("resume"))
async def cmd_resume(message: types.Message):
    if not is_owner(message.from_user.id):
        return
    await set_emergency_pause(False)
    await message.answer("🟢 Assistant *RESUMED*. Auto-replies are live for all active contacts.", parse_mode="Markdown")

@dp.message(F.chat.type == "private", Command("status"))
async def cmd_status(message: types.Message):
    if not is_owner(message.from_user.id):
        return
    contacts = await get_active_contacts()
    paused = await is_emergency_paused()
    await message.answer(
        f"🤖 *System Status*\n"
        f"• Bot: Online\n"
        f"• Mode: 100% Autonomous (Secretary Mode)\n"
        f"• Master Switch: {'Paused 🔴' if paused else 'Active 🟢'}\n"
        f"• Active Contacts in Supabase: *{len(contacts)}*\n"
        f"• Introductions: Strictly Disabled (Natural Conversation)",
        parse_mode="Markdown"
    )

# ----------------- PRIVATE CHAT AUTO-REPLY HANDLER -----------------

@dp.message(F.chat.type == "private")
async def handle_contact_message(message: types.Message):
    # If the owner sends a non-command message, acknowledge or do nothing
    if is_owner(message.from_user.id):
        if not message.text or not message.text.startswith("/"):
            await message.answer("👑 Hello Leul! Use `/menu` to manage active contacts or `/add <username>` to add one.", parse_mode="Markdown")
        return

    text = message.text or message.caption or ""
    if not text.strip():
        return

    # Check emergency pause
    if await is_emergency_paused():
        logger.warning(f"Ignored message from {message.from_user.id} because system is emergency paused")
        return

    username = message.from_user.username
    user_id = str(message.from_user.id)
    chat_id = str(message.chat.id)

    # Lookup contact in Supabase
    contact = await find_contact(username=username, user_id=user_id)

    if not contact:
        logger.info(f"Untouched: @{username or user_id} is not in Supabase contacts list")
        return

    if contact.get("contact_status") != "active":
        logger.info(f"Untouched: @{username or user_id} is not active (status: {contact.get('contact_status')})")
        return

    # If contact exists but telegram_user_id was null, bind it automatically
    if not contact.get("telegram_user_id"):
        # We can update user_id in background
        pass

    logger.info(f"Auto-replying to active contact: @{username or user_id} ({contact.get('display_name')})")

    # Send typing action
    await bot.send_chat_action(chat_id=message.chat.id, action=ChatAction.TYPING)

    # Get or create conversation in Supabase
    conv = await get_or_create_conversation(contact["id"], chat_id)

    # Generate AI reply in Secretary Mode
    reply_text, detected_lang = await generate_ai_reply(text, contact.get("display_name"))

    # Send the reply directly in the private chat
    sent_msg = await message.answer(reply_text)

    # Save incoming & outgoing messages to Supabase
    await save_message(conv["id"], "incoming", text, detected_lang, status="received", telegram_message_id=str(message.message_id))
    await save_message(conv["id"], "outgoing", reply_text, detected_lang, status="sent", telegram_message_id=str(sent_msg.message_id))

    logger.info(f"Auto-reply successfully sent to @{username or user_id} in {detected_lang}")

# ----------------- BUSINESS MESSAGE HANDLER -----------------

@dp.business_message()
async def handle_business_message(message: types.Message):
    # Handles messages if Telegram Business is connected
    text = message.text or message.caption or ""
    if not text.strip():
        return

    # Never reply to messages sent by the owner himself
    if is_owner(message.from_user.id):
        return

    if await is_emergency_paused():
        return

    username = message.from_user.username
    user_id = str(message.from_user.id)

    contact = await find_contact(username=username, user_id=user_id)
    if not contact or contact.get("contact_status") != "active":
        return

    logger.info(f"[Business] Auto-replying to: @{username or user_id}")
    reply_text, detected_lang = await generate_ai_reply(text, contact.get("display_name"))

    await message.answer(reply_text, business_connection_id=message.business_connection_id)

# ----------------- MAIN ENTRYPOINT -----------------

async def main():
    logger.info("Starting Personal AI Representative Python Bot...")
    # Delete webhook to switch to polling cleanly
    await bot.delete_webhook(drop_pending_updates=False)
    me = await bot.get_me()
    logger.info(f"Bot authorized: @{me.username} (ID: {me.id})")
    logger.info("Ready! Listening to private chats with 0 invite requirements...")
    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())
