"""Tests for the pure logic (search rules, file checks, reminder stages). Run: pytest"""
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest

from app.constants import category_for, parse_date, sniff_mime
from app.reminders import stage_for, template
from app.search_logic import rule_interpret

MEMBERS = [
    {"id": "m1", "name": "Papa", "relation": "Father"},
    {"id": "m2", "name": "Mummy", "relation": "Mother"},
    {"id": "m3", "name": "Johra", "relation": "self"},
]


def test_search_person_type_action():
    r = rule_interpret("Find Papa’s PAN card", MEMBERS)
    assert (r["person_id"], r["doc_type"], r["action"]) == ("m1", "PAN Card", "view")
    r = rule_interpret("download mom insurance", MEMBERS)
    assert (r["person_id"], r["doc_type"], r["action"]) == ("m2", "Insurance Document", "download")
    r = rule_interpret("share my passport", MEMBERS)
    assert (r["person_id"], r["doc_type"], r["action"]) == ("m3", "Passport", "share")


def test_pan_is_not_found_inside_other_words():
    assert rule_interpret("company papers", MEMBERS)["doc_type"] is None


def test_leftover_words():
    assert rule_interpret("find machine learning", MEMBERS)["words"] == ["machine", "learning"]


def test_stages():
    assert [stage_for(d) for d in (-1, 0, 7, 8, 30, 31, 90, 91)] == ["expired", "d7", "d7", "d30", "d30", "d90", "d90", None]


def test_message_template():
    doc = {"name": "Passport", "doc_type": "Passport"}
    assert "expires in 25 days" in template("Papa", doc, 25) and "renewal" in template("Papa", doc, 25)
    assert "expired 3 days ago" in template("Papa", doc, -3)


def test_file_sniffing():
    assert sniff_mime(b"%PDF-1.7 ...") == "application/pdf"
    assert sniff_mime(b"\x89PNG\r\n\x1a\nxxxx") == "image/png"
    assert sniff_mime(b"\xff\xd8\xff\xe0xxxx") == "image/jpeg"
    assert sniff_mime(b"MZ\x90\x00 this is an exe") is None


def test_categories_and_dates():
    assert category_for("Passport") == "gov" and category_for("Course / Skill Certificate") == "cert" and category_for("Anything else") == "other"
    assert parse_date("") is None and parse_date(None) is None
    assert parse_date("2027-03-31") == "2027-03-31"
    with pytest.raises(ValueError):
        parse_date("31/03/2027")
