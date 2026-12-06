"""Turns 'Find Papa's PAN card' into person + document type + action using plain rules (no AI needed)."""
import re

RELATION_ALIASES = {
    "papa": "father", "dad": "father", "daddy": "father", "father": "father",
    "mummy": "mother", "mom": "mother", "mother": "mother", "maa": "mother", "mama": "mother",
    "brother": "brother", "bhai": "brother", "sister": "sister", "didi": "sister",
    "grandmother": "grandmother", "dadi": "grandmother", "nani": "grandmother",
    "grandfather": "grandfather", "dada": "grandfather", "nana": "grandfather",
    "wife": "wife", "husband": "husband", "son": "son", "daughter": "daughter",
    "my": "self", "me": "self", "mine": "self", "myself": "self",
}
TYPE_PATTERNS = [
    (r"\b(aadhaar|aadhar|adhar)\b", "Aadhaar Card"),
    (r"\bpan\b", "PAN Card"),
    (r"\bpassport\b", "Passport"),
    (r"\b(driving|licence|license|dl)\b", "Driving Licence"),
    (r"\bvoter\b", "Voter ID"),
    (r"\bbirth\b", "Birth Certificate"),
    (r"\b(marksheet|mark sheet|marks)\b", "Marksheet"),
    (r"\b(course|skill)\b", "Course / Skill Certificate"),
    (r"\binsurance\b", "Insurance Document"),
    (r"\b(medical|health|prescription|report)\b", "Medical Document"),
    (r"\b(bank|passbook|cheque|statement)\b", "Bank Document"),
]
STOPWORDS = {
    "find", "show", "open", "get", "give", "me", "my", "the", "a", "an", "of", "for", "please", "download", "save",
    "share", "send", "card", "document", "documents", "doc", "file", "copy", "s", "to", "and", "i", "want", "need",
}


def rule_interpret(query: str, members: list[dict]) -> dict:
    q = query.lower().replace("’", "'")
    q_plain = re.sub(r"'s\b", " ", q)
    tokens = re.findall(r"[a-z0-9]+", q_plain)

    person_id = None
    for m in members:  # a member's own name wins
        if re.search(rf"\b{re.escape(m['name'].lower())}\b", q_plain):
            person_id = m["id"]
            break
    if person_id is None:  # then words like papa, mummy, my
        for t in tokens:
            relation = RELATION_ALIASES.get(t)
            if not relation:
                continue
            for m in members:
                if m["relation"].strip().lower() == relation:
                    person_id = m["id"]
                    break
            if person_id:
                break

    doc_type = None
    for pattern, label in TYPE_PATTERNS:
        if re.search(pattern, q_plain):
            doc_type = label
            break

    action = "view"
    if re.search(r"\b(download|save)\b", q_plain):
        action = "download"
    elif re.search(r"\b(share|send|forward)\b", q_plain):
        action = "share"

    name_words = {m["name"].lower() for m in members}
    words = [t for t in tokens if t not in STOPWORDS and t not in RELATION_ALIASES and t not in name_words]
    return {"person_id": person_id, "doc_type": doc_type, "action": action, "words": words}
