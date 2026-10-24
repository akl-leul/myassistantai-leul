import re

ETHIOPIC_REGEX = re.compile(r"[\u1200-\u137F]")

LATIN_AMHARIC_WORDS = {
    "endet", "endiet", "neh", "nesh", "nachihu", "selam", "salam", "tadiya",
    "min", "menden", "alew", "yellem", "dehna", "tiru", "betam", "eshi",
    "ishee", "ayzohe", "ayzosh", "ahun", "ahununu", "zare", "nege", "behwala",
    "man", "aytew", "amargna", "tchlaleh", "tchelaleh", "algebagnim", "fidel",
    "yene", "fikir", "konjo", "gobez", "abate", "emebete", "balege", "areg"
}

def detect_language(text: str) -> str:
    """
    Detects language category:
    - 'amharic_ethiopic': Ethiopic script
    - 'amharic_latin': Latin transliterated Amharic
    - 'english': Conversational English
    - 'mixed': Mixed code-switching
    """
    text_clean = text.strip()
    if not text_clean:
        return "english"

    ethiopic_chars = ETHIOPIC_REGEX.findall(text_clean)
    ethiopic_ratio = len(ethiopic_chars) / max(1, len(text_clean.replace(" ", "")))

    if ethiopic_ratio > 0.25:
        return "amharic_ethiopic"

    words = re.findall(r"[a-zA-Z]+", text_clean.lower())
    if not words:
        return "amharic_ethiopic" if ethiopic_chars else "english"

    amharic_match_count = sum(1 for w in words if w in LATIN_AMHARIC_WORDS)
    ratio = amharic_match_count / len(words)

    if amharic_match_count >= 1 and ratio >= 0.2:
        return "amharic_latin"

    if ethiopic_chars and len(words) > 0:
        return "mixed"

    if amharic_match_count >= 1:
        return "mixed"

    return "english"
