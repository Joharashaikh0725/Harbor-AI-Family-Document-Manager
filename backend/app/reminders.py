"""Daily expiry check. Safe to run many times: each (document, stage) is notified once."""
import logging
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from . import ai
from .config import settings

log = logging.getLogger("harbor.reminders")

TIPS = {
    "Passport": "Start your renewal now.",
    "Driving Licence": "Book a renewal slot at the RTO.",
    "Insurance Document": "Renew it before the cover lapses.",
    "Medical Document": "Check whether a fresh report is needed.",
    "Bank Document": "Ask the bank to renew it.",
}


def stage_for(days: int) -> str | None:
    if days < 0:
        return "expired"
    if days <= 7:
        return "d7"
    if days <= 30:
        return "d30"
    if days <= 90:
        return "d90"
    return None


def template(member_name: str, doc: dict, days: int) -> str:
    if days < 0:
        when = f"expired {-days} days ago"
    elif days == 0:
        when = "expires today"
    else:
        when = f"expires in {days} days"
    return f"{member_name}’s {doc['name']} {when}. {TIPS.get(doc['doc_type'], 'Please review it.')}"


def _chunks(items: list, size: int):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def today_local() -> date:
    try:
        return datetime.now(ZoneInfo(settings.timezone)).date()
    except Exception:
        return date.today()


def run(sb, today: date | None = None) -> int:
    """Create the reminders that are due. Returns how many new ones were made."""
    today = today or today_local()
    cutoff = (today + timedelta(days=90)).isoformat()
    docs = sb.table("documents").select("id,family_id,member_id,doc_type,name,expiry_date").lte("expiry_date", cutoff).execute().data
    if not docs:
        return 0

    existing = set()
    for chunk in _chunks([d["id"] for d in docs], 100):
        for n in sb.table("notifications").select("document_id,stage").in_("document_id", chunk).execute().data:
            existing.add((n["document_id"], n["stage"]))

    names = {}
    for chunk in _chunks(list({d["member_id"] for d in docs}), 100):
        for m in sb.table("members").select("id,name").in_("id", chunk).execute().data:
            names[m["id"]] = m["name"]

    rows = []
    for d in docs:
        days = (date.fromisoformat(d["expiry_date"]) - today).days
        stage = stage_for(days)
        if stage is None or (d["id"], stage) in existing:
            continue
        who = names.get(d["member_id"], "Someone")
        rows.append({
            "family_id": d["family_id"], "document_id": d["id"], "stage": stage,
            "message": ai.write_reminder(who, d, days) or template(who, d, days),
        })
    if rows:  # the unique (document_id, stage) key makes a repeat or a second server harmless
        sb.table("notifications").upsert(rows, on_conflict="document_id,stage", ignore_duplicates=True).execute()
    log.info("Reminders created: %s", len(rows))
    return len(rows)
