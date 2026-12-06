from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response

from ..auth import family_dep
from ..config import settings
from ..db import get_client
from ..schemas import MemberIn

router = APIRouter(prefix="/api", tags=["members"])


@router.get("/members")
def list_members(fam: dict = Depends(family_dep)):
    return get_client().table("members").select("id,name,relation").eq("family_id", fam["id"]).order("created_at").execute().data


@router.post("/members", status_code=201)
def add_member(body: MemberIn, fam: dict = Depends(family_dep)):
    name, relation = body.name.strip(), body.relation.strip()
    if not name or not relation:
        raise HTTPException(422, "Name and relation are required.")
    row = get_client().table("members").insert({"family_id": fam["id"], "name": name, "relation": relation}).execute().data[0]
    return {"id": row["id"], "name": row["name"], "relation": row["relation"]}


@router.delete("/members/{member_id}", status_code=204)
def delete_member(member_id: UUID, fam: dict = Depends(family_dep)):
    sb, mid = get_client(), str(member_id)
    found = sb.table("members").select("id").eq("id", mid).eq("family_id", fam["id"]).limit(1).execute().data
    if not found:
        raise HTTPException(404, "Member not found.")
    paths = [r["file_path"] for r in sb.table("documents").select("file_path").eq("member_id", mid).execute().data]
    for i in range(0, len(paths), 100):  # files first, so none are left behind in storage
        sb.storage.from_(settings.bucket).remove(paths[i:i + 100])
    sb.table("members").delete().eq("id", mid).eq("family_id", fam["id"]).execute()  # documents and reminders go with it
    return Response(status_code=204)
