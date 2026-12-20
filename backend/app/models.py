from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, Text, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from .database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=True)
    role = Column(String(30), nullable=False, default="student")
    is_active = Column(Boolean, default=True)
    student = relationship("Student", back_populates="user", uselist=False)
    company = relationship("Company", back_populates="user", uselist=False)

class Student(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    department = Column(String(100), nullable=False)
    year = Column(String(30), nullable=False)
    cgpa = Column(Float, default=0)
    attendance = Column(Float, default=0)
    phone = Column(String(30), default="")
    bio = Column(Text, default="")
    user = relationship("User", back_populates="student")
    skills = relationship("StudentSkill", back_populates="student", cascade="all, delete-orphan")
    certifications = relationship("Certification", back_populates="student", cascade="all, delete-orphan")
    projects = relationship("Project", back_populates="student", cascade="all, delete-orphan")

class Skill(Base):
    __tablename__ = "skills"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)

class StudentSkill(Base):
    __tablename__ = "student_skills"
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    skill_id = Column(Integer, ForeignKey("skills.id"))
    level = Column(String(30), default="Intermediate")
    student = relationship("Student", back_populates="skills")
    skill = relationship("Skill")

class Certification(Base):
    __tablename__ = "certifications"
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    name = Column(String(180), nullable=False)
    issuer = Column(String(180), default="")
    student = relationship("Student", back_populates="certifications")

class Project(Base):
    __tablename__ = "projects"
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    name = Column(String(180), nullable=False)
    description = Column(Text, default="")
    student = relationship("Student", back_populates="projects")

class Company(Base):
    __tablename__ = "companies"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)
    name = Column(String(180), nullable=False)
    location = Column(String(120), default="")
    verified = Column(Boolean, default=True)
    user = relationship("User", back_populates="company")

class Opportunity(Base):
    __tablename__ = "opportunities"
    id = Column(Integer, primary_key=True)
    company_id = Column(Integer, ForeignKey("companies.id"))
    kind = Column(String(30), nullable=False)  # internship/job
    title = Column(String(180), nullable=False)
    description = Column(Text, default="")
    skills = Column(String(1000), default="")
    department = Column(String(120), default="")
    domain = Column(String(120), default="")
    min_cgpa = Column(Float, default=0)
    year = Column(String(60), default="")
    location = Column(String(120), default="")
    mode = Column(String(30), default="On-site")
    stipend_or_salary = Column(String(100), default="")
    salary_lpa = Column(Float, default=0)
    posted_at = Column(DateTime, default=datetime.utcnow, index=True)
    deadline = Column(String(30), default="")
    source = Column(String(60), default="CollegeAssistAI", index=True)
    source_url = Column(String(1000), default="")
    apply_url = Column(String(1000), default="")
    source_verified = Column(Boolean, default=False)
    active = Column(Boolean, default=True)

class Application(Base):
    __tablename__ = "applications"
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    opportunity_id = Column(Integer, ForeignKey("opportunities.id"))
    status = Column(String(30), default="Applied")
    created_at = Column(DateTime, default=datetime.utcnow)

class Feedback(Base):
    __tablename__ = "feedback"
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    company_id = Column(Integer, ForeignKey("companies.id"))
    rating = Column(Integer, default=5)
    comment = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

class RecentAccess(Base):
    __tablename__ = "recent_access"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    item_type = Column(String(40))
    item_id = Column(Integer)
    label = Column(String(200))
    accessed_at = Column(DateTime, default=datetime.utcnow)

class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    message = Column(String(500))
    read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    session_id = Column(String(80), index=True)
    role = Column(String(20))
    message = Column(Text)
    intent = Column(String(80), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

class ChatDocument(Base):
    __tablename__ = "chat_documents"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    session_id = Column(String(80), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    content = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

class KnowledgeDocument(Base):
    """Admin-curated college sources shared with all students' helpdesk chats."""
    __tablename__ = "knowledge_documents"
    id = Column(Integer, primary_key=True)
    title = Column(String(255), nullable=False)
    category = Column(String(100), nullable=False, default="General")
    source_date = Column(String(40), default="")
    filename = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
