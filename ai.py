"""Optional AI helpers. If ANTHROPIC_API_KEY is empty, every function falls back to rules and templates."""
import json
import logging

from .config import settings
from .constants import DOC_TYPES
from .search_logic import rule_interpret

log = logging.getLogger("harbor.ai")
API_URL = "https://api.anthropic.com/v1/messages"


def _ask(system: str, user: str, max_tokens: int = 300) -> str | None:
    if not settings.anthropic_key:
        return None
    try:
        import httpx

        r = httpx.post(
            API_URL,
            headers={"x-api-key": settings.anthropic_key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={"model": settings.anthropic_model, "max_tokens": max_tokens, "system": system, "messages": [{"role": "user", "content": user}]},
            timeout=15,
        )
        r.raise_for_status()
        return "".join(b.get("text", "") for b in r.json().get("content", [])).strip()
    except Exception:
        log.warning("AI call failed; using the built-in rules instead", exc_info=True)
        return None


def interpret(query: str, members: list[dict]) -> dict:
    """Person + document type + action. The AI can read looser wording; the rules always back it up."""
    base = rule_interpret(query, members)
    text = _ask(
        'You turn a request about family documents into JSON. Reply with JSON only, no other text: '
        '{"member_id": string or null, "doc_type": string or null, "action": "view" or "download" or "share"}. '
        f"Family members: {json.dumps([{'id': m['id'], 'name': m['name'], 'relation': m['relation']} for m in members])}. "
        f"doc_type must be one of {json.dumps(DOC_TYPES)} or null.",
        query,
    )
    if not text:
        return base
    try:
        data = json.loads(text[text.index("{"): text.rindex("}") + 1])
    except ValueError:
        return base
    ids = {m["id"] for m in members}
    if data.get("member_id") in ids:
        base["person_id"] = data["member_id"]
    if data.get("doc_type") in DOC_TYPES:
        base["doc_type"] = data["doc_type"]
    if data.get("action") in ("view", "download", "share"):
        base["action"] = data["action"]
    return base


def write_reminder(member_name: str, doc: dict, days: int) -> str | None:
    """One friendly sentence, or None to use the template."""
    when = f"expired {-days} days ago" if days < 0 else "expires today" if days == 0 else f"expires in {days} days"
    text = _ask(
        "Write one short, friendly reminder sentence (under 30 words) for a family document app. No emojis. Plain text only.",
        f"{member_name}'s {doc['name']} ({doc['doc_type']}) {when}.",
        max_tokens=80,
    )
    return text if text and len(text) < 220 else None
