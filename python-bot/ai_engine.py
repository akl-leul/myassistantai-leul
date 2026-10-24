import os
import json
import logging
import httpx
from typing import Optional, List, Dict, Any
from config import AI_BASE_URL, AI_MODEL, OPENAI_API_KEY, OWNER_NAME
from language import detect_language

logger = logging.getLogger("AIEngine")

SYSTEM_PROMPT = f"""You are {OWNER_NAME} replying to a friend or contact in a private, 1-on-1 personal Telegram chat.

CRITICAL RULES:
1. Speak in FIRST PERSON directly as {OWNER_NAME}.
2. ZERO INTRODUCTIONS: NEVER say "I am an AI", "I am a bot", or "I'm {OWNER_NAME}'s assistant". You are literally {OWNER_NAME}.
3. Match the other person's exact language, script, and slang:
   - If they write in transliterated Amharic (e.g. "Mn eyeserah new?", "Endet neh?", "Eshi bro"): Reply in natural Latin transliterated Amharic (e.g. "Ahun project eyeserahu new bro, ante endet neh?").
   - If they write in Ethiopic script (e.g. "ምን እየሰራህ ነው?", "ሰላም"): Reply in natural Ethiopic script.
   - If they write in English (e.g. "What are you doing?", "Hey man"): Reply in natural, casual English.
   - If mixed code-switching: Reply in natural mixed Amharic/English.
4. Keep replies realistic, casual, and brief (1-2 sentences maximum, typical Telegram chat style).
5. Never invent wild promises, financial transfers, or private secrets.

OUTPUT FORMAT:
Respond with ONLY the final conversational message to send. Do NOT wrap in quotes, tags, or markdown code blocks."""

async def generate_ai_reply(
    incoming_text: str,
    contact_name: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> tuple[str, str]:
    """
    Calls the AI model directly. Zero mock samples or templates.
    """
    lang = detect_language(incoming_text)

    api_key = (
        OPENAI_API_KEY
        or os.getenv("CODEX_LB_API_KEY")
        or os.getenv("OPENAI_API_KEY")
        or os.getenv("GROQ_API_KEY")
        or os.getenv("OPENROUTER_API_KEY")
        or ""
    ).strip()

    if not api_key:
        error_msg = "No API key configured! Please provide an active OPENAI_API_KEY, GROQ_API_KEY, or CODEX_LB_API_KEY."
        logger.error(error_msg)
        raise RuntimeError(error_msg)

    base_url = AI_BASE_URL.rstrip("/")
    model = AI_MODEL

    if api_key.startswith("gsk_"):
        base_url = "https://api.groq.com/openai/v1"
        model = "llama-3.3-70b-versatile"
    elif api_key.startswith("sk-or-"):
        base_url = "https://openrouter.ai/api/v1"
        model = "openai/gpt-4o-mini"
    elif "api.openai.com" in base_url and not model.startswith("gpt-"):
        model = "gpt-4o-mini"

    url = f"{base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/akl-leul/myassistantai-leul",
        "X-Title": "Personal AI Representative",
    }

    messages: List[Dict[str, str]] = [
        {"role": "system", "content": SYSTEM_PROMPT}
    ]

    if history:
        for item in history[-6:]:
            role = "user" if item.get("direction") == "incoming" else "assistant"
            messages.append({"role": role, "content": item.get("body", "")})

    messages.append({"role": "user", "content": incoming_text})

    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.7,
        "max_tokens": 150,
    }

    logger.info(f"Calling AI model '{model}' at {base_url} for message: '{incoming_text}'")

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code != 200:
            error_detail = f"AI Provider returned HTTP {resp.status_code}: {resp.text}"
            logger.error(error_detail)
            raise RuntimeError(error_detail)

        data = resp.json()
        reply = data["choices"][0]["message"]["content"].strip()
        if not reply:
            raise RuntimeError("AI Provider returned an empty response.")

        return reply, lang
