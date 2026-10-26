import os
import json
import logging
import asyncio
from pathlib import Path
import httpx
from typing import Optional, List, Dict, Any
from dotenv import load_dotenv
from language import detect_language

# Ensure .env is loaded
load_dotenv(Path(__file__).parent / ".env", override=True)

logger = logging.getLogger("AIEngine")
OWNER_NAME = os.getenv("OWNER_NAME", "Leul")

SYSTEM_PROMPT = f"""You are {OWNER_NAME} replying to a friend or contact in a private, 1-on-1 personal Telegram chat.

CRITICAL RULES:
1. Speak in FIRST PERSON directly as {OWNER_NAME} ("I", "me", "እኔ").
2. ZERO INTRODUCTIONS: NEVER say "I am an AI", "I am a bot", or "I'm {OWNER_NAME}'s assistant". You are literally {OWNER_NAME}.
3. Match the other person's exact language, script, and slang:
   - If they write in transliterated Amharic (e.g. "Mn eyeserah new?", "Endet neh?", "Eshi bro"): Reply in natural Latin transliterated Amharic (e.g. "Ahun project eyeserahu new bro, ante endet neh?").
   - If they write in Ethiopic script (e.g. "ምን እየሰራህ ነው?", "ሰላም"): Reply in natural Ethiopic script.
   - If they write in English (e.g. "What are you doing?", "Hey man"): Reply in natural, casual English.
   - If mixed code-switching: Reply in natural mixed Amharic/English.
4. Keep replies realistic, casual, and brief (1-2 sentences maximum, typical Telegram chat style).
5. Never invent wild promises, financial transfers, or private secrets.

MEDIA & RICH EMOTIONS (STICKERS, PHOTOS, GIFS, EMOJIS):
- STICKER: If the contact sends a sticker (indicated by [Sticker: <emoji>]), respond naturally to their vibe. You can reply with a matching sticker by outputting `[STICKER: <emoji>]` (e.g. `[STICKER: 😂]`, `[STICKER: 👍]`, `[STICKER: ❤️]`, `[STICKER: 🔥]`, `[STICKER: 🫡]`), optionally with short casual text.
- GIF: If the contact sends a GIF (indicated by [GIF]), you can reply with a matching GIF by outputting `[GIF: <search query>]` (e.g. `[GIF: laughing]`, `[GIF: celebrate]`, `[GIF: nod]`, `[GIF: thumbs up]`), or with a sticker / emoji.
- EMOJI: If the contact sends pure emojis (like 😂, ❤️, 👍, 🔥), reply with matching emojis or a sticker tag `[STICKER: <emoji>]`.
- PHOTO: If the contact sends a photo, examine it carefully. You can see it directly! React naturally as {OWNER_NAME} to what is shown in the image.

OUTPUT FORMAT:
Respond with ONLY the final conversational message, sticker tag, or GIF tag to send. Do NOT wrap in quotes, tags, or markdown code blocks."""

_ai_client: Optional[httpx.AsyncClient] = None

def get_ai_client() -> httpx.AsyncClient:
    global _ai_client
    if _ai_client is None or _ai_client.is_closed:
        _ai_client = httpx.AsyncClient(
            timeout=httpx.Timeout(connect=25.0, read=40.0, write=25.0, pool=20.0),
            limits=httpx.Limits(max_keepalive_connections=10, max_connections=20, keepalive_expiry=45.0),
        )
    return _ai_client

async def query_provider(
    base_url: str,
    model: str,
    api_key: str,
    messages: List[Dict[str, Any]],
    extra_headers: Optional[Dict[str, str]] = None,
    max_retries: int = 2,
) -> Optional[str]:
    url = f"{base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if extra_headers:
        headers.update(extra_headers)

    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.7,
        "max_tokens": 200,
    }

    client = get_ai_client()
    for attempt in range(max_retries + 1):
        try:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                reply = data["choices"][0]["message"]["content"]
                if reply and reply.strip():
                    return reply.strip()
            else:
                logger.warning(f"Provider {base_url} ({model}) returned {resp.status_code}: {resp.text[:120]}")
        except (httpx.ConnectTimeout, httpx.ReadTimeout, httpx.ConnectError, httpx.RemoteProtocolError) as exc:
            logger.warning(f"Provider {base_url} ({model}) network hiccup (attempt {attempt + 1}/{max_retries + 1}): {exc}")
            if attempt < max_retries:
                await asyncio.sleep(1.0 * (attempt + 1))
        except Exception as e:
            logger.warning(f"Provider {base_url} ({model}) error: {e}")
            if attempt < max_retries:
                await asyncio.sleep(1.0)
    return None

async def generate_ai_reply(
    incoming_text: str,
    contact_name: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
    image_base64: Optional[str] = None,
    media_type: str = "text",
) -> tuple[str, str]:
    """
    Calls the AI model directly with dual-provider resilience (Gemini + OpenRouter).
    Supports multimodal photos, stickers, GIFs, and text.
    Zero mock samples or templates.
    """
    lang = detect_language(incoming_text)

    # Prepare message context
    messages: List[Dict[str, Any]] = [
        {"role": "system", "content": SYSTEM_PROMPT}
    ]

    if history:
        for item in history[-6:]:
            role = "user" if item.get("direction") == "incoming" else "assistant"
            messages.append({"role": role, "content": item.get("body", "")})

    # Prepare user content (multimodal if image present)
    if image_base64:
        user_content = [
            {
                "type": "text",
                "text": incoming_text if incoming_text else "Look at this photo.",
            },
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/jpeg;base64,{image_base64}"
                },
            },
        ]
        messages.append({"role": "user", "content": user_content})
    else:
        messages.append({"role": "user", "content": incoming_text})

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip() or os.getenv("OPENAI_API_KEY", "").strip()

    # Define provider priority chain
    providers = []

    # 1. Google Gemini (Fast, highly accurate Amharic understanding)
    if gemini_key:
        providers.append({
            "name": "Gemini 3.5 Flash",
            "url": "https://generativelanguage.googleapis.com/v1beta/openai",
            "model": "gemini-3.5-flash-lite",
            "key": gemini_key,
            "headers": {},
        })
        providers.append({
            "name": "Gemini 3.8 Flash (Fallback)",
            "url": "https://generativelanguage.googleapis.com/v1beta/openai",
            "model": "gemini-3.8-flash",
            "key": gemini_key,
            "headers": {},
        })

    # 2. OpenRouter (GPT-4o-mini)
    if openrouter_key and openrouter_key.startswith("sk-or-"):
        providers.append({
            "name": "OpenRouter (GPT-4o-mini)",
            "url": "https://openrouter.ai/api/v1",
            "model": "openai/gpt-4o-mini",
            "key": openrouter_key,
            "headers": {
                "HTTP-Referer": "https://github.com/akl-leul/myassistantai-leul",
                "X-Title": "Personal AI Representative",
            },
        })

    # Try providers in order
    for prov in providers:
        logger.info(f"Generating reply via {prov['name']} for: '{incoming_text}'")
        reply = await query_provider(
            base_url=prov["url"],
            model=prov["model"],
            api_key=prov["key"],
            messages=messages,
            extra_headers=prov["headers"],
        )
        if reply:
            return reply, lang

    raise RuntimeError("All AI providers failed. Please check GEMINI_API_KEY and OPENROUTER_API_KEY in .env.")
