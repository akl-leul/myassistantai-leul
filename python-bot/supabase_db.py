import uuid
import datetime
import asyncio
import logging
import httpx
from typing import Optional, Dict, Any, List
from config import SUPABASE_URL, SUPABASE_KEY

logger = logging.getLogger("SupabaseDB")

HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}

_client: Optional[httpx.AsyncClient] = None

def get_http_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(connect=25.0, read=30.0, write=25.0, pool=20.0),
            limits=httpx.Limits(max_keepalive_connections=15, max_connections=30, keepalive_expiry=45.0),
            headers=HEADERS,
        )
    return _client

async def request_with_retry(
    method: str,
    path: str,
    max_retries: int = 2,
    **kwargs
) -> Optional[httpx.Response]:
    client = get_http_client()
    url = f"{SUPABASE_URL.rstrip('/')}{path}"
    for attempt in range(max_retries + 1):
        try:
            resp = await client.request(method, url, **kwargs)
            return resp
        except (httpx.ConnectTimeout, httpx.ReadTimeout, httpx.ConnectError, httpx.RemoteProtocolError, httpx.PoolTimeout) as exc:
            if attempt == max_retries:
                logger.warning(f"Supabase request {method} {url} failed after {max_retries + 1} attempts: {exc}")
                return None
            await asyncio.sleep(0.75 * (attempt + 1))
        except Exception as e:
            logger.error(f"Unexpected error in Supabase request {method} {url}: {e}")
            return None
    return None

async def get_owner_profile() -> Optional[Dict[str, Any]]:
    resp = await request_with_retry("GET", "/rest/v1/profiles?select=*&limit=1")
    if resp and resp.status_code == 200:
        data = resp.json()
        return data[0] if data else None
    return None

async def is_emergency_paused() -> bool:
    resp = await request_with_retry("GET", "/rest/v1/assistant_settings?select=emergency_paused,is_enabled&limit=1")
    if resp and resp.status_code == 200:
        data = resp.json()
        if data:
            settings = data[0]
            return bool(settings.get("emergency_paused", 0) == 1 or settings.get("is_enabled", 1) == 0)
    return False

async def set_emergency_pause(paused: bool) -> bool:
    payload = {
        "emergency_paused": 1 if paused else 0,
        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }
    resp = await request_with_retry("PATCH", "/rest/v1/assistant_settings?limit=1", json=payload)
    return resp is not None and resp.status_code in (200, 204)

async def get_active_contacts() -> List[Dict[str, Any]]:
    resp = await request_with_retry("GET", "/rest/v1/contacts?contact_status=eq.active&select=*")
    if resp and resp.status_code == 200:
        return resp.json()
    return []

async def find_contact(username: Optional[str] = None, user_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if username:
        clean = username.lstrip("@").strip().lower()
        resp = await request_with_retry("GET", f"/rest/v1/contacts?telegram_username=ilike.{clean}&select=*&limit=1")
        if resp and resp.status_code == 200 and resp.json():
            return resp.json()[0]

    if user_id:
        resp = await request_with_retry("GET", f"/rest/v1/contacts?telegram_user_id=eq.{user_id}&select=*&limit=1")
        if resp and resp.status_code == 200 and resp.json():
            return resp.json()[0]

    return None

async def add_or_activate_contact(username: str, display_name: Optional[str] = None) -> Dict[str, Any]:
    clean = username.lstrip("@").strip()
    existing = await find_contact(username=clean)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    if existing:
        resp = await request_with_retry(
            "PATCH",
            f"/rest/v1/contacts?id=eq.{existing['id']}",
            json={"contact_status": "active", "updated_at": now}
        )
        return resp.json()[0] if resp and resp.status_code == 200 else existing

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
    resp = await request_with_retry("POST", "/rest/v1/contacts", json=payload)
    if resp and resp.status_code in (200, 201):
        return resp.json()[0]
    return payload

async def deactivate_contact(username: str) -> bool:
    clean = username.lstrip("@").strip()
    existing = await find_contact(username=clean)
    if not existing:
        return False

    resp = await request_with_retry(
        "PATCH",
        f"/rest/v1/contacts?id=eq.{existing['id']}",
        json={"contact_status": "disabled", "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}
    )
    return resp is not None and resp.status_code in (200, 204)

async def get_or_create_conversation(contact_id: str, chat_id: str) -> Dict[str, Any]:
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    resp = await request_with_retry(
        "GET",
        f"/rest/v1/conversations?contact_id=eq.{contact_id}&telegram_chat_id=eq.{chat_id}&select=*&limit=1"
    )
    if resp and resp.status_code == 200 and resp.json():
        return resp.json()[0]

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
    resp = await request_with_retry("POST", "/rest/v1/conversations", json=payload)
    if resp and resp.status_code in (200, 201):
        return resp.json()[0]
    return payload

async def get_recent_messages(conversation_id: str, limit: int = 6) -> List[Dict[str, Any]]:
    resp = await request_with_retry(
        "GET",
        f"/rest/v1/messages?conversation_id=eq.{conversation_id}&order=created_at.desc&limit={limit}&select=direction,body"
    )
    if resp and resp.status_code == 200:
        msgs = resp.json()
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

    await request_with_retry("POST", "/rest/v1/messages", json=payload)
    await request_with_retry(
        "PATCH",
        f"/rest/v1/conversations?id=eq.{conversation_id}",
        json={"last_message_at": now, "updated_at": now}
    )
