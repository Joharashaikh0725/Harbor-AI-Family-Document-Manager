"""Who is calling? The frontend sends the Supabase login token; Supabase tells us which user it belongs to."""
import time
from dataclasses import dataclass

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .db import get_client

bearer = HTTPBearer(auto_error=False)
_CACHE: dict[str, tuple[float, "CurrentUser"]] = {}
_TTL = 60  # seconds a verified token is remembered, to save a round trip on every request


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str | None


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> CurrentUser:
    if creds is None or not creds.credentials:
        raise HTTPException(401, "Please sign in.")
    token = creds.credentials
    hit = _CACHE.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        res = get_client().auth.get_user(token)
        user = res.user if res else None
    except Exception:
        user = None
    if user is None:
        raise HTTPException(401, "Your session is invalid or expired. Please sign in again.")
    who = CurrentUser(id=str(user.id), email=getattr(user, "email", None))
    if len(_CACHE) > 500:
        _CACHE.clear()
    _CACHE[token] = (time.time() + _TTL, who)
    return who


def family_dep(user: CurrentUser = Depends(current_user)) -> dict:
    """The caller's Family Space. Every route that touches data is scoped to it."""
    rows = get_client().table("families").select("id,name").eq("owner_id", user.id).limit(1).execute().data
    if not rows:
        raise HTTPException(404, "No family space yet.")
    return rows[0]
