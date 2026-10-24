import json
import httpx
from typing import Optional
from config import AI_BASE_URL, AI_MODEL, OPENAI_API_KEY, OWNER_NAME
from language import detect_language

SYSTEM_PROMPT = f"""You are managing Telegram chat automation in SECRETARY MODE for {OWNER_NAME}.

CRITICAL RULES:
1. NO INTRODUCTIONS AT ALL: NEVER introduce yourself as an AI, bot, or virtual assistant. Never say "I am {OWNER_NAME}'s AI assistant" or "I am an automated system".
2. Jump straight into the conversation naturally and organically, replying directly to what the person said.
3. SECRETARY MODE DUTIES:
   - Handle incoming chats politely, warmly, and efficiently.
   - Acknowledge messages, answer routine inquiries, and take note of requests for {OWNER_NAME}.
   - Keep answers concise, natural, and friendly (typical Telegram text style, not robotic or bureaucratic).
4. Match the incoming message's language, tone, script, and level of formality:
   - Amharic in Ethiopic script: reply naturally in Ethiopic script.
   - Amharic in Latin transliteration (e.g. "Endet neh?", "Min new?"): reply in natural Latin transliterated Amharic (e.g. "Dehna negn bro, endet neh?").
   - English: reply in natural conversational English.
   - Mixed code-switching: reply in natural mixed Amharic/English.
5. NEVER invent personal commitments, promises, specific physical whereabouts, schedules, or financial agreements on behalf of {OWNER_NAME}.
6. Keep responses brief (1-3 sentences maximum).

OUTPUT FORMAT:
Respond with only the final reply text to send to the contact. Do not wrap in quotes or code blocks."""

def rule_based_fallback(incoming_text: str, lang: str) -> str:
    msg = incoming_text.lower().strip()

    if lang == "amharic_ethiopic":
        if "እንዴት" in msg or "ሰላም" in msg:
            return "ሰላም! ደህና ነኝ፣ እንዴት ነህ? መልዕክትህ ደርሶኛል፣ በቅርቡ እመልስልሃለሁ።"
        return "ሰላም! መልዕክትህ ደርሶኛል፣ አይቼ በቅርቡ አነጋግርሃለሁ።"

    elif lang == "amharic_latin":
        if "endet" in msg or "selam" in msg:
            return "Selam! Dehna negn bro, endet neh? Messagehin ayche ahununu emelsalehu!"
        elif "tchlaleh" in msg or "amargna" in msg:
            return "Awo bro echelalehu, min nebber?"
        elif "min new" in msg or "tadiya" in msg:
            return "Dehna new bro! Hulu salam new, ahun busy negn gin melektek derrsognal."
        return "Eshi bro, melektek derrsognal, ayche ahununu ewesdalehu!"

    elif lang == "mixed":
        return f"Selam! Thanks for reaching out. Got your message and I'll get back to you shortly."

    else:
        if any(g in msg for g in ("hello", "hey", "hi")):
            return "Hey there! Doing well, thank you. What's up?"
        return "Got your message, will review and get back to you shortly!"

async def generate_ai_reply(incoming_text: str, contact_name: Optional[str] = None) -> tuple[str, str]:
    """
    Returns (reply_text, detected_language)
    """
    lang = detect_language(incoming_text)

    if not OPENAI_API_KEY:
        return rule_based_fallback(incoming_text, lang), lang

    try:
        url = f"{AI_BASE_URL.rstrip('/')}/chat/completions"
        headers = {
            "Authorization": f"Bearer {OPENAI_API_KEY}",
            "Content-Type": "application/json",
        }
        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": incoming_text},
        ]
        payload = {
            "model": AI_MODEL,
            "messages": messages,
            "temperature": 0.7,
            "max_tokens": 200,
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                reply = data["choices"][0]["message"]["content"].strip()
                if reply:
                    return reply, lang

    except Exception as e:
        print(f"[AI Engine] Error calling {AI_MODEL}: {e}, using fallback.")

    return rule_based_fallback(incoming_text, lang), lang
