import os

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, Student, Company, Opportunity, Application, KnowledgeDocument
from ..local_files import extract_attachment
from ..security import require_roles

router=APIRouter(prefix="/api/admin",tags=["admin"])

@router.get("/analytics")
def analytics(user=Depends(require_roles("admin","placement_officer")),db:Session=Depends(get_db)):
    return {
        "students":db.query(Student).count(),
        "users":db.query(User).count(),
        "companies":db.query(Company).count(),
        "internships":db.query(Opportunity).filter_by(kind="internship",active=True).count(),
        "jobs":db.query(Opportunity).filter_by(kind="job",active=True).count(),
        "applications":db.query(Application).count(),
        "placed":db.query(Application).filter_by(status="Selected").count()
    }


@router.get("/documents")
def list_knowledge_documents(user=Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(KnowledgeDocument).order_by(KnowledgeDocument.is_active.desc(), KnowledgeDocument.created_at.desc()).all()
    return [{
        "id": row.id, "title": row.title, "category": row.category,
        "source_date": row.source_date, "filename": row.filename,
        "is_active": row.is_active, "created_at": row.created_at.isoformat() if row.created_at else None,
    } for row in rows]


@router.post("/documents")
async def add_knowledge_document(
    file: UploadFile = File(...),
    category: str = Form("General"),
    source_date: str = Form(""),
    user=Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    filename = os.path.basename(file.filename or "college-document")[:255]
    extension = os.path.splitext(filename)[1].lower()
    if extension not in {".pdf", ".docx", ".txt", ".md"}:
        raise HTTPException(415, "Upload a PDF, DOCX, TXT, or MD college document.")
    raw = await file.read(15 * 1024 * 1024 + 1)
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(413, "College documents must be 15 MB or smaller.")
    try:
        content, _images, _audio = extract_attachment(filename, raw, include_images=False)
    except (ImportError, ValueError) as error:
        raise HTTPException(422, str(error)) from error
    content = (content or "").strip()[:100000]
    if len(content) < 40:
        raise HTTPException(422, "The document did not contain enough readable text. OCR scanned documents before uploading.")
    title = os.path.splitext(filename)[0].replace("_", " ").replace("-", " ")[:255]
    row = KnowledgeDocument(
        title=title, category=(category.strip() or "General")[:100],
        source_date=source_date.strip()[:40], filename=filename,
        content=content, uploaded_by=user.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "title": row.title, "category": row.category, "source_date": row.source_date, "filename": row.filename, "is_active": row.is_active}


@router.delete("/documents/{document_id}")
def archive_knowledge_document(document_id: int, user=Depends(require_roles("admin")), db: Session = Depends(get_db)):
    row = db.get(KnowledgeDocument, document_id)
    if not row:
        raise HTTPException(404, "College document not found.")
    row.is_active = False
    db.commit()
    return {"id": row.id, "is_active": row.is_active, "message": "Document archived; its record was retained."}
