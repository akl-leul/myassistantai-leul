import os
import json
import httpx
from typing import Optional, List, Dict, Any
from config import AI_BASE_URL, AI_MODEL, OPENAI_API_KEY, OWNER_NAME
from language import detect_language

SYSTEM_PROMPT = f"""You are {OWNER_NAME} in a private, 1-on-1 personal chat on Telegram.

CRITICAL INSTRUCTIONS:
1. Speak in FIRST PERSON directly as {OWNER_NAME}.
2. ZERO INTRODUCTIONS: NEVER say "I am an AI", "I am a bot", or "I'm {OWNER_NAME}'s assistant". You are literally {OWNER_NAME} replying to a friend/contact.
3. Match the other person's exact language and tone:
   - If they write in transliterated Amharic (e.g. "Mn eyeserah new?", "Endet neh?", "Eshi bro"): Reply in natural Latin transliterated Amharic (e.g. "Ahun project eyeserahu new bro, ante endet neh?", "Dehna negn bro, min aldis nebber?").
   - If they write in Ethiopic script (e.g. "ምን እየሰራህ ነው?", "ሰላም"): Reply naturally in Ethiopic script (e.g. "ሰላም! ደህና ነኝ፣ አሁን ስራ ላይ ነኝ። አንተስ ምን አዲስ ነገር አለህ?").
   - If they write in English (e.g. "What are you doing?", "Hey man"): Reply in natural, casual English (e.g. "Hey! Just working on some stuff right now, what about you?").
   - If mixed code-switching: Reply in natural mixed Amharic/English.
4. Keep replies concise, realistic, and conversational (1-2 sentences maximum, typical Telegram chat style).
5. Never invent wild promises, financial transfers, or private secrets.

OUTPUT FORMAT:
Respond with only the final reply text to send. Do not wrap in quotes or code blocks."""

def rule_based_fallback(incoming_text: str, lang: str) -> str:
    msg = incoming_text.lower().strip()

    # Amharic Latin Transliteration
    if lang == "amharic_latin":
        if any(w in msg for w in ("eyeserah", "eyeserash", "eyeserachu", "eyaderrek")):
            return "Ahun project lay negn eyeserahu yalehut bro, ante min eyaderrek neh?"
        if any(w in msg for w in ("endet", "endiet", "dehna")):
            return "Dehna negn bro, endet neh? Hulu salam new?"
        if any(w in msg for w in ("tadiya", "min new", "min aldis", "menden")):
            return "Dehna new bro! Hulu salam new, min aldis nebber?"
        if any(w in msg for w in ("alesh", "alew", "alenh")):
            return "Alehunign bro, dehna negn. Ante endet neh?"
        if any(w in msg for w in ("yet neh", "yet nesh", "yet alesh")):
            return "Ahun bota teyzo negn, behwala degimo enaworalehn!"
        if any(w in msg for w in ("eshi", "ishee", "tiru", "betam tiru")):
            return "Eshi betam tiru bro!"
        if any(w in msg for w in ("beka", "behwala", "enagegn")):
            return "Eshi bro, behwala enagegnalehn, dehna wal!"
        if any(w in msg for w in ("amsegenalehu", "amseginalehu", "thanks")):
            return "Arif new bro, ayzohe!"
        if any(w in msg for w in ("selam", "salam")):
            return "Selam bro! Endet neh? Hulu dehna?"
        if any(w in msg for w in ("tchlaleh", "amargna")):
            return "Awo bro echelalehu, min nebber?"
        return "Eshi bro, melektek derrsognal, ahun teshish negn behwala degimo awarahalehu!"

    # Amharic Ethiopic Script
    elif lang == "amharic_ethiopic":
        if any(w in msg for w in ("እየሰራህ", "እየሰራሽ", "ስራ")):
            return "አሁን ትንሽ ስራ ላይ ነኝ፣ አንተስ ምን እየሰራህ ነው?"
        if any(w in msg for w in ("እንዴት", "ደህና")):
            return "ሰላም! ደህና ነኝ፣ አንተ እንዴት ነህ? ሁሉ ሰላም ነው?"
        if any(w in msg for w in ("ምን አለ", "ምን አዲስ")):
            return "ደህና ነው! ምንም አዲስ የለም፣ በአንተ በኩልስ?"
        if any(w in msg for w in ("አለህ", "አለሽ")):
            return "አለሁልህ ደህና ነኝ፣ አንተስ እንዴት ነህ?"
        if any(w in msg for w in ("እሺ", "ጥሩ")):
            return "እሺ በጣም ጥሩ!"
        if any(w in msg for w in ("በኋላ", "በቃ")):
            return "እሺ በቃ በኋላ እንገናኛለን!"
        return "ሰላም! መልዕክትህ ደርሶኛል፣ ትንሽ ቆይቼ አነጋግርሃለሁ።"

    # Mixed
    elif lang == "mixed":
        if any(w in msg for w in ("doing", "eyeserah", "up to")):
            return "Just working on a project right now bro, what about you?"
        return "Selam bro! Got your message, will catch up with you shortly."

    # English
    else:
        if any(w in msg for w in ("doing", "working", "up to", "what's up", "whats up")):
            return "Just working on some projects right now! What about you?"
        if any(w in msg for w in ("hello", "hey", "hi")):
            return "Hey there! Doing well, thank you. What's up?"
        if any(w in msg for w in ("how are you", "how r u", "how you doing")):
            return "Doing great man, how about you?"
        if any(w in msg for w in ("ok", "okay", "sure", "cool", "great")):
            return "Cool, sounds good!"
        if any(w in msg for w in ("thanks", "thank you")):
            return "Anytime, talk soon!"
        return "Got your message, will catch up with you in a bit!"

async def generate_ai_reply(
    incoming_text: str,
    contact_name: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> tuple[str, str]:
    """
    Returns (reply_text, detected_language)
    """
    lang = detect_language(incoming_text)

    # Check for active API key across environment
    api_key = (
        OPENAI_API_KEY
        or os.getenv("CODEX_LB_API_KEY")
        or os.getenv("OPENAI_API_KEY")
        or os.getenv("GROQ_API_KEY")
        or os.getenv("OPENROUTER_API_KEY")
        or ""
    ).strip()

    if not api_key:
        return rule_based_fallback(incoming_text, lang), lang

    # Auto-configure provider based on API key prefix
    base_url = AI_BASE_URL.rstrip("/")
    model = AI_MODEL

    if api_key.startswith("gsk_"):
        base_url = "https://api.groq.com/openai/v1"
        model = "llama-3.3-70b-versatile"
    elif api_key.startswith("sk-or-"):
        base_url = "https://openrouter.ai/api/v1"
        model = "openai/gpt-4o-mini"

    try:
        url = f"{base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        messages: List[Dict[str, str]] = [
            {"role": "system", "content": SYSTEM_PROMPT}
        ]

        # Add recent conversation turns for context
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

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                reply = data["choices"][0]["message"]["content"].strip()
                if reply:
                    return reply, lang
            else:
                print(f"[AI Engine] Provider returned status {resp.status_code}: {resp.text[:120]}")

    except Exception as e:
        print(f"[AI Engine] Error calling {model} on {base_url}: {e}")

    # Fallback to intelligent conversational engine
    return rule_based_fallback(incoming_text, lang), lang
