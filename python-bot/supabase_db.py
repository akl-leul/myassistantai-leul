import uuid
import datetime
import httpx
from typing import Optional, Dict, Any, List
from config import SUPABASE_URL, SUPABASE_KEY

HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}

async def get_owner_profile() -> Optional[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/profiles?select=*&limit=1",
            headers=HEADERS,
        )
        if r.status_code == 200:
            data = r.json()
            return data[0] if data else None
        return None

async def is_emergency_paused() -> bool:
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/assistant_settings?select=emergency_paused,is_enabled&limit=1",
            headers=HEADERS,
        )
        if r.status_code == 200:
            data = r.json()
            if data:
                settings = data[0]
                return bool(settings.get("emergency_paused", 0) == 1 or settings.get("is_enabled", 1) == 0)
        return False

async def set_emergency_pause(paused: bool) -> bool:
    async with httpx.AsyncClient(timeout=10.0) as client:
        payload = {"emergency_paused": 1 if paused else 0, "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}
        r = await client.patch(
            f"{SUPABASE_URL}/rest/v1/assistant_settings?limit=1",
            headers=HEADERS,
            json=payload,
        )
        return r.status_code in (200, 204)

async def get_active_contacts() -> List[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/contacts?contact_status=eq.active&select=*",
            headers=HEADERS,
        )
        if r.status_code == 200:
            return r.json()
        return []

async def find_contact(username: Optional[str] = None, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=10.0) as client:
        if username:
            clean = username.lstrip("@").strip().lower()
            r = await client.get(
                f"{SUPABASE_URL}/rest/v1/contacts?telegram_username=ilike.{clean}&select=*&limit=1",
                headers=HEADERS,
            )
            if r.status_code == 200 and r.json():
                return r.json()[0]

        if user_id:
            r = await client.get(
                f"{SUPABASE_URL}/rest/v1/contacts?telegram_user_id=eq.{user_id}&select=*&limit=1",
                headers=HEADERS,
            )
            if r.status_code == 200 and r.json():
                return r.json()[0]

        return None

async def add_or_activate_contact(username: str, display_name: Optional[str] = None) -> Dict[str, Any]:
    clean = username.lstrip("@").strip()
    existing = await find_contact(username=clean)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    async with httpx.AsyncClient(timeout=10.0) as client:
        if existing:
            r = await client.patch(
                f"{SUPABASE_URL}/rest/v1/contacts?id=eq.{existing['id']}",
                headers=HEADERS,
                json={"contact_status": "active", "updated_at": now},
            )
            return r.json()[0] if r.status_code == 200 else existing

        profile = await get_owner_profile()
        owner_id = profile["id"] if profile else "5b7268d5-19da-429a-902e-c4fb534b0446"
        new_id = str(uuid.uuid4())

        payload = {
            "id": new_id,
            "owner_id": owner_id,
            "display_name": display_name or clean,
            "telegram_username": clean,
            "registration_status": "verified",
            "identity_verified": 1,
            "contact_status": "active",
            "language_preference": "auto",
            "created_at": now,
            "updated_at": now,
        }
        r = await client.post(
            f"{SUPABASE_URL}/rest/v1/contacts",
            headers=HEADERS,
            json=payload,
        )
        if r.status_code in (200, 201):
            return r.json()[0]
        return payload

async def deactivate_contact(username: str) -> bool:
    clean = username.lstrip("@").strip()
    existing = await find_contact(username=clean)
    if not existing:
        return False

    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.patch(
            f"{SUPABASE_URL}/rest/v1/contacts?id=eq.{existing['id']}",
            headers=HEADERS,
            json={"contact_status": "disabled", "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()},
        )
        return r.status_code in (200, 204)

async def get_or_create_conversation(contact_id: str, chat_id: str) -> Dict[str, Any]:
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/conversations?contact_id=eq.{contact_id}&telegram_chat_id=eq.{chat_id}&select=*&limit=1",
            headers=HEADERS,
        )
        if r.status_code == 200 and r.json():
            return r.json()[0]

        profile = await get_owner_profile()
        owner_id = profile["id"] if profile else "5b7268d5-19da-429a-902e-c4fb534b0446"
        new_id = str(uuid.uuid4())

        payload = {
            "id": new_id,
            "owner_id": owner_id,
            "contact_id": contact_id,
            "telegram_chat_id": str(chat_id),
            "status": "active",
            "last_message_at": now,
            "created_at": now,
            "updated_at": now,
        }
        r = await client.post(
            f"{SUPABASE_URL}/rest/v1/conversations",
            headers=HEADERS,
            json=payload,
        )
        if r.status_code in (200, 201):
            return r.json()[0]
        return payload

async def get_recent_messages(conversation_id: str, limit: int = 6) -> List[Dict[str, Any]]:
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.get(
            f"{SUPABASE_URL}/rest/v1/messages?conversation_id=eq.{conversation_id}&order=created_at.desc&limit={limit}&select=direction,body",
            headers=HEADERS,
        )
        if r.status_code == 200:
            msgs = r.json()
            msgs.reverse()
            return msgs
        return []

async def save_message(
    conversation_id: str,
    direction: str,
    body: str,
    language: str,
    status: str = "sent",
    telegram_message_id: Optional[str] = None
) -> None:
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    profile = await get_owner_profile()
    owner_id = profile["id"] if profile else "5b7268d5-19da-429a-902e-c4fb534b0446"
    new_id = str(uuid.uuid4())

    payload = {
        "id": new_id,
        "owner_id": owner_id,
        "conversation_id": conversation_id,
        "direction": direction,
        "sender_type": "contact" if direction == "incoming" else "ai",
        "body": body,
        "detected_language": language,
        "status": status,
        "telegram_message_id": str(telegram_message_id) if telegram_message_id else None,
        "ai_generated": 1 if direction == "outgoing" else 0,
        "created_at": now,
        "updated_at": now,
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        await client.post(f"{SUPABASE_URL}/rest/v1/messages", headers=HEADERS, json=payload)
        await client.patch(
            f"{SUPABASE_URL}/rest/v1/conversations?id=eq.{conversation_id}",
            headers=HEADERS,
            json={"last_message_at": now, "updated_at": now},
        )
