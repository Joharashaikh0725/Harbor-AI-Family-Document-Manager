import hmac

from fastapi import APIRouter, Depends, Header, HTTPException

from .. import reminders
from ..auth import family_dep
from ..config import settings
from ..db import get_client

router = APIRouter(prefix="/api", tags=["notifications"])


@router.get("/notifications")
def list_notifications(fam: dict = Depends(family_dep)):
    return (
        get_client().table("notifications").select("id,message,stage,document_id,created_at")
        .eq("family_id", fam["id"]).order("created_at", desc=True).limit(100).execute().data
    )


@router.post("/internal/run-reminders")
def run_reminders(x_cron_secret: str = Header(default="")):
    """For an outside scheduler (cron, Supabase, GitHub Actions). Disabled unless CRON_SECRET is set."""
    if not settings.cron_secret or not hmac.compare_digest(x_cron_secret, settings.cron_secret):
        raise HTTPException(403, "Not allowed.")
    return {"created": reminders.run(get_client())}
