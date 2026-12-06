"""Document types, categories and file checks. Pure Python, no web framework."""
from datetime import date

DOC_TYPES = [
    "Aadhaar Card", "PAN Card", "Passport", "Driving Licence", "Voter ID", "Birth Certificate",
    "Educational Certificate", "Course / Skill Certificate", "Marksheet",
    "Insurance Document", "Medical Document", "Bank Document", "Other",
]
CATEGORIES = ["gov", "edu", "cert", "fin", "med", "other"]
CATEGORY_OF = {
    "Aadhaar Card": "gov", "PAN Card": "gov", "Passport": "gov", "Driving Licence": "gov", "Voter ID": "gov", "Birth Certificate": "gov",
    "Educational Certificate": "edu", "Marksheet": "edu", "Course / Skill Certificate": "cert",
    "Insurance Document": "fin", "Bank Document": "fin", "Medical Document": "med",
}
ALLOWED = {"application/pdf": ".pdf", "image/png": ".png", "image/jpeg": ".jpg"}
PUBLIC_COLUMNS = "id,member_id,doc_type,category,name,issue_date,expiry_date,notes,file_name,mime_type,created_at"
PUBLIC_KEYS = PUBLIC_COLUMNS.split(",")


def category_for(doc_type: str) -> str:
    return CATEGORY_OF.get(doc_type, "other")


def sniff_mime(data: bytes) -> str | None:
    """Decide the file type from its first bytes, not from the name the browser sent."""
    if data.startswith(b"%PDF"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    return None


def parse_date(value, field: str = "date") -> str | None:
    """'' or None -> None. Otherwise a YYYY-MM-DD string, or ValueError."""
    if value is None or str(value).strip() == "":
        return None
    try:
        return date.fromisoformat(str(value).strip()).isoformat()
    except ValueError:
        raise ValueError(f"{field} must look like 2027-03-31.")
