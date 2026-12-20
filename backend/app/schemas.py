from pydantic import BaseModel, Field, field_validator
from typing import Optional

class LoginIn(BaseModel):
    email: str
    password: str

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=8, max_length=72)
    department: str = Field(min_length=2, max_length=100)
    year: str = Field(min_length=2, max_length=30)

    @field_validator("name", "department", "year")
    @classmethod
    def trim_required_text(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be empty")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        value = value.strip().lower()
        if "@" not in value or value.startswith("@") or value.endswith("@"):
            raise ValueError("Enter a valid email address")
        return value

class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: Optional[str] = Field(default="default", max_length=80)

class StudentProfileUpdate(BaseModel):
    department: str = Field(min_length=2, max_length=100)
    year: str = Field(min_length=2, max_length=30)
    cgpa: float = Field(ge=0, le=10)
    attendance: float = Field(ge=0, le=100)
    skills: list[str] = Field(max_length=40)

class OpportunityOut(BaseModel):
    id: int
    kind: str
    title: str
    company: str
    description: str
    skills: list[str]
    department: str
    domain: str = ""
    min_cgpa: float
    year: str
    location: str
    mode: str
    stipend_or_salary: str
    salary_lpa: float = 0
    posted_at: Optional[str] = None
    deadline: str
    source: str = ""
    source_url: str = ""
    apply_url: str = ""
    source_verified: bool = False
    match: Optional[int] = None
    eligible: Optional[bool] = None
    missing_skills: list[str] = []
