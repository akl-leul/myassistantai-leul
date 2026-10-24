import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env file from the current directory, overriding system env vars
env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path, override=True)

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "8667615310:AAEArQM6ZTA9k-5-jXR6wJbODOq-Fk785rg")
TELEGRAM_OWNER_CHAT_ID = os.getenv("TELEGRAM_OWNER_CHAT_ID", "6335370752")

AI_PROVIDER = os.getenv("AI_PROVIDER", "openrouter")
AI_MODEL = os.getenv("AI_MODEL", "openai/gpt-4o-mini")
AI_BASE_URL = os.getenv("AI_BASE_URL", "https://openrouter.ai/api/v1")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY") or os.getenv("CODEX_LB_API_KEY") or ""

SUPABASE_URL = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "https://fjaaiijbjzhpbzjomige.supabase.co")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

OWNER_NAME = os.getenv("OWNER_NAME", "Leul")
