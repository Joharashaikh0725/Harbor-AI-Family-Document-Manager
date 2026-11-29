"""One Supabase client using the service_role key (server only). All access checks happen in this backend."""
from functools import lru_cache

from .config import settings


@lru_cache
def get_client():
    from supabase import create_client  # imported here so the pure-logic modules work without it

    if not settings.supabase_url or not settings.service_key:
        raise RuntimeError("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env")
    return create_client(settings.supabase_url, settings.service_key)
