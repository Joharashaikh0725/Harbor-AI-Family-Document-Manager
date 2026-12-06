"""Settings, read from environment variables (backend/.env)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE = Path(__file__).resolve().parent.parent
load_dotenv(BASE / ".env")


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


class Settings:
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    bucket = os.getenv("STORAGE_BUCKET", "documents")
    max_upload_mb = _int("MAX_UPLOAD_MB", 10)
    origins = [o.strip() for o in os.getenv("FRONTEND_ORIGINS", "http://localhost:8000,http://localhost:5500,http://127.0.0.1:5500").split(",") if o.strip()]
    cron_secret = os.getenv("CRON_SECRET", "")
    anthropic_key = os.getenv("ANTHROPIC_API_KEY", "")
    anthropic_model = os.getenv("ANTHROPIC_MODEL", "claude-haiku-5-5")
    reminder_hour = _int("REMINDER_HOUR", 9)
    timezone = os.getenv("TIMEZONE", "Asia/Kolkata")
    scheduler_on = os.getenv("ENABLE_SCHEDULER", "true").lower() != "false"
    signed_url_seconds = _int("SIGNED_URL_SECONDS", 60)
    frontend_dir = BASE.parent / "frontend"


settings = Settings()
