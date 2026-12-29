"""Runtime settings, read once from the environment (and the project's .env)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
load_dotenv(ROOT_DIR / ".env")


def _database_url() -> str:
    url = os.getenv("DATABASE_URL") or f"sqlite:///{(BACKEND_DIR / 'mawid.sqlite').as_posix()}"
    for prefix in ("postgresql://", "postgres://"):  # Neon and Vercel give a driver-less URL
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = _database_url()
CLINIC_PATH = BACKEND_DIR / "data" / "clinic.json"
SERVERLESS = bool(os.getenv("VERCEL"))
DEMO_MODE = os.getenv("DEMO_MODE", "1") == "1"
CRON_SECRET = os.getenv("CRON_SECRET", "")
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL") or "gemini-3.5-flash"
# Default to the real API when a key exists, otherwise the offline rules (tests, local runs without a key).
LLM_PROVIDER = (os.getenv("LLM_PROVIDER") or ("gemini" if GEMINI_API_KEY else "fake")).lower()

WHATSAPP_TOKEN = os.getenv("WHATSAPP_TOKEN", "")
WHATSAPP_PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "")
WHATSAPP_VERIFY_TOKEN = os.getenv("WHATSAPP_VERIFY_TOKEN", "")
WHATSAPP_APP_SECRET = os.getenv("WHATSAPP_APP_SECRET", "")

MAX_MESSAGE_CHARS = 600
HISTORY_TURNS = 12
MAX_STEPS = 6
