from fastapi import APIRouter, Depends, HTTPException

from ..auth import CurrentUser, current_user, family_dep
from ..db import get_client
from ..schemas import FamilyIn

router = APIRouter(prefix="/api", tags=["family"])


@router.get("/family")
def get_family(fam: dict = Depends(family_dep)):
    return fam


@router.post("/family", status_code=201)
def create_family(body: FamilyIn, user: CurrentUser = Depends(current_user)):
    sb = get_client()
    rows = sb.table("families").select("id,name").eq("owner_id", user.id).limit(1).execute().data
    if rows:  # one Family Space per account
        return rows[0]
    name = body.name.strip()
    if not name:
        raise HTTPException(422, "Give your Family Space a name.")
    row = sb.table("families").insert({"owner_id": user.id, "name": name}).execute().data[0]
    return {"id": row["id"], "name": row["name"]}
