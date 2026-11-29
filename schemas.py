from typing import Optional

from pydantic import BaseModel, Field


class FamilyIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class MemberIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    relation: str = Field(min_length=1, max_length=40)


class DocPatch(BaseModel):
    doc_type: Optional[str] = None
    category: Optional[str] = None
    name: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    notes: Optional[str] = None


class SearchIn(BaseModel):
    query: str = Field(min_length=1, max_length=200)
