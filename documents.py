from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile

from ..auth import family_dep
from ..config import settings
from ..constants import ALLOWED, CATEGORIES, PUBLIC_COLUMNS, PUBLIC_KEYS, category_for, parse_date, sniff_mime
from ..db import get_client
from ..schemas import DocPatch

router = APIRouter(prefix="/api", tags=["documents"])


def _public(row: dict) -> dict:
    return {k: row.get(k) for k in PUBLIC_KEYS}


def _date(value, field):
    try:
        return parse_date(value, field)
    except ValueError as e:
        raise HTTPException(422, str(e))


def _get_doc(sb, family_id: str, doc_id: str) -> dict:
    rows = sb.table("documents").select(PUBLIC_COLUMNS + ",file_path").eq("id", doc_id).eq("family_id", family_id).limit(1).execute().data
    if not rows:
        raise HTTPException(404, "Document not found.")
    return rows[0]


@router.get("/documents")
def list_documents(member_id: UUID | None = None, fam: dict = Depends(family_dep)):
    q = get_client().table("documents").select(PUBLIC_COLUMNS).eq("family_id", fam["id"])
    if member_id:
        q = q.eq("member_id", str(member_id))
    return q.order("created_at", desc=True).execute().data


@router.post("/documents", status_code=201)
def create_document(
    file: UploadFile = File(...),
    member_id: UUID = Form(...),
    doc_type: str = Form(...),
    name: str = Form(""),
    category: str = Form(""),
    issue_date: str = Form(""),
    expiry_date: str = Form(""),
    notes: str = Form(""),
    fam: dict = Depends(family_dep),
):
    sb, mid = get_client(), str(member_id)
    if not sb.table("members").select("id").eq("id", mid).eq("family_id", fam["id"]).limit(1).execute().data:
        raise HTTPException(404, "Member not found.")
    doc_type = doc_type.strip()
    if not doc_type or len(doc_type) > 60:
        raise HTTPException(422, "Document type is required (60 characters at most).")
    issue, expiry = _date(issue_date, "Issue date"), _date(expiry_date, "Expiry date")

    limit = settings.max_upload_mb * 1024 * 1024
    data = file.file.read(limit + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > limit:
        raise HTTPException(413, f"The file is larger than {settings.max_upload_mb} MB.")
    mime = sniff_mime(data)
    if mime is None:
        raise HTTPException(415, "Only PDF, PNG and JPG files are allowed.")

    path = f"{fam['id']}/{mid}/{uuid4().hex}{ALLOWED[mime]}"  # random name, never the user's file name
    sb.storage.from_(settings.bucket).upload(path, data, {"content-type": mime})
    row = {
        "family_id": fam["id"], "member_id": mid, "doc_type": doc_type,
        "category": category if category in CATEGORIES else category_for(doc_type),
        "name": (name.strip() or doc_type)[:120], "issue_date": issue, "expiry_date": expiry,
        "notes": notes.strip()[:1000], "file_path": path,
        "file_name": Path(file.filename or "document").name[:120], "mime_type": mime, "size_bytes": len(data),
    }
    try:
        saved = sb.table("documents").insert(row).execute().data[0]
    except Exception:
        sb.storage.from_(settings.bucket).remove([path])  # do not leave an orphan file
        raise HTTPException(500, "Could not save the document. Please try again.")
    return _public(saved)


@router.patch("/documents/{doc_id}")
def update_document(doc_id: UUID, body: DocPatch, fam: dict = Depends(family_dep)):
    sb, did = get_client(), str(doc_id)
    current = _get_doc(sb, fam["id"], did)
    sent, changes = body.model_fields_set, {}
    if "doc_type" in sent and body.doc_type is not None:
        t = body.doc_type.strip()
        if not t or len(t) > 60:
            raise HTTPException(422, "Document type is required (60 characters at most).")
        changes["doc_type"] = t
    if "category" in sent and body.category is not None:
        if body.category not in CATEGORIES:
            raise HTTPException(422, "Unknown category.")
        changes["category"] = body.category
    if "name" in sent and body.name is not None:
        changes["name"] = (body.name.strip() or changes.get("doc_type") or current["doc_type"])[:120]
    if "issue_date" in sent:
        changes["issue_date"] = _date(body.issue_date, "Issue date")
    if "expiry_date" in sent:
        changes["expiry_date"] = _date(body.expiry_date, "Expiry date")
    if "notes" in sent:
        changes["notes"] = (body.notes or "").strip()[:1000]
    if not changes:
        return _public(current)
    saved = sb.table("documents").update(changes).eq("id", did).eq("family_id", fam["id"]).execute().data[0]
    if "expiry_date" in changes and changes["expiry_date"] != current.get("expiry_date"):
        sb.table("notifications").delete().eq("document_id", did).execute()  # new date, so reminders can fire again
    return _public(saved)


@router.delete("/documents/{doc_id}", status_code=204)
def delete_document(doc_id: UUID, fam: dict = Depends(family_dep)):
    sb, did = get_client(), str(doc_id)
    doc = _get_doc(sb, fam["id"], did)
    sb.storage.from_(settings.bucket).remove([doc["file_path"]])
    sb.table("documents").delete().eq("id", did).eq("family_id", fam["id"]).execute()
    return Response(status_code=204)


@router.get("/documents/{doc_id}/url")
def document_url(doc_id: UUID, download: bool = False, fam: dict = Depends(family_dep)):
    """A short-lived signed link to the private file. The file is never public."""
    sb = get_client()
    doc = _get_doc(sb, fam["id"], str(doc_id))
    bucket = sb.storage.from_(settings.bucket)
    if download:
        res = bucket.create_signed_url(doc["file_path"], settings.signed_url_seconds, {"download": doc.get("file_name") or True})
    else:
        res = bucket.create_signed_url(doc["file_path"], settings.signed_url_seconds)
    url = res.get("signedURL") or res.get("signedUrl") or ""
    if url.startswith("/"):  # some library versions return only the path
        url = f"{settings.supabase_url}/storage/v1{url}"
    if not url:
        raise HTTPException(500, "Could not create a link for this file.")
    return {"url": url, "expires_in": settings.signed_url_seconds}
