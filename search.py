from fastapi import APIRouter, Depends

from .. import ai
from ..auth import family_dep
from ..constants import PUBLIC_COLUMNS
from ..db import get_client
from ..schemas import SearchIn

router = APIRouter(prefix="/api", tags=["search"])


@router.post("/search")
def search(body: SearchIn, fam: dict = Depends(family_dep)):
    sb = get_client()
    members = sb.table("members").select("id,name,relation").eq("family_id", fam["id"]).execute().data
    docs = sb.table("documents").select(PUBLIC_COLUMNS).eq("family_id", fam["id"]).order("created_at", desc=True).execute().data

    parsed = ai.interpret(body.query, members)
    person = next((m for m in members if m["id"] == parsed["person_id"]), None)

    results = docs
    if person:
        results = [d for d in results if d["member_id"] == person["id"]]
    if parsed["doc_type"]:
        results = [d for d in results if d["doc_type"] == parsed["doc_type"]]
    if not person and not parsed["doc_type"]:  # no person or type found: match the leftover words against names and notes
        words = parsed["words"]
        results = [d for d in docs if words and all(w in f"{d['name']} {d['doc_type']} {d.get('notes') or ''}".lower() for w in words)]

    return {
        "person": {"id": person["id"], "name": person["name"]} if person else None,
        "doc_type": parsed["doc_type"],
        "action": parsed["action"],
        "results": results,
    }
