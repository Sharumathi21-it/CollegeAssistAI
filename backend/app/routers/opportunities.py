from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Opportunity, Company, Application, Student, RecentAccess
from ..security import current_user
from ..nlp.matching import match_opportunity

router = APIRouter(prefix="/api/opportunities", tags=["opportunities"])

def result(o, c, st, requested=None):
    have = [x.skill.name for x in st.skills] if st else []
    score, eligible, missing = match_opportunity(have, st, o, requested)

    return {
        "id": o.id,
        "kind": o.kind,
        "title": o.title,
        "company": c.name,
        "description": o.description,
        "skills": [x.strip() for x in (o.skills or "").split(",") if x.strip()],
        "department": o.department,
        "domain": o.domain or "",
        "min_cgpa": o.min_cgpa,
        "year": o.year,
        "location": o.location,
        "mode": o.mode,
        "stipend_or_salary": o.stipend_or_salary,
        "salary_lpa": float(o.salary_lpa or 0),
        "posted_at": o.posted_at.isoformat() if o.posted_at else None,
        "deadline": o.deadline,
        "source": "CollegeAssistAI" if o.source == "CampusAI" else (o.source or "CollegeAssistAI"),
        "source_url": o.source_url or "",
        "apply_url": o.apply_url or "",
        "source_verified": bool(o.source_verified),
        "match": score,
        "eligible": eligible,
        "missing_skills": missing,
    }

@router.get("")
def list_opportunities(
    kind: str | None = None,
    skill: str | None = None,
    location: str | None = None,
    source: str | None = None,
    domain: str | None = None,

    # Server-side recent filter.
    recent_days: int | None = Query(default=None, ge=1, le=3660),

    # Salary range.
    min_lpa: float | None = Query(default=None, ge=0),
    max_lpa: float | None = Query(default=None, ge=0),

    # Opportunity requirement range.
    min_required_cgpa: float | None = Query(default=None, ge=0, le=10),
    max_required_cgpa: float | None = Query(default=None, ge=0, le=10),

    # Deadline range in YYYY-MM-DD.
    deadline_from: str | None = None,
    deadline_to: str | None = None,

    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    st = db.query(Student).filter(Student.user_id == user.id).first()

    q = (
        db.query(Opportunity, Company)
        .join(Company, Opportunity.company_id == Company.id)
        .filter(Opportunity.active == True)
    )

    if kind:
        q = q.filter(Opportunity.kind == kind)

        # Internship dashboard uses only the portals selected for the
        # internship view: Government, Internshala, LinkedIn and Naukri.
        if kind == "internship":
            q = q.filter(
                Opportunity.source.in_(
                    ["Government", "Internshala", "LinkedIn", "Naukri"]
                )
            )

    if skill:
        q = q.filter(Opportunity.skills.ilike(f"%{skill}%"))

    if location:
        q = q.filter(Opportunity.location.ilike(f"%{location}%"))

    if source:
        q = q.filter(Opportunity.source == source)

    if domain:
        q = q.filter(Opportunity.domain == domain)

    if recent_days:
        cutoff = datetime.utcnow() - timedelta(days=recent_days)
        q = q.filter(Opportunity.posted_at >= cutoff)

    if min_lpa is not None:
        # Internships have salary_lpa = 0 and are therefore unaffected
        # unless the user explicitly asks for a minimum salary.
        q = q.filter(Opportunity.salary_lpa >= min_lpa)

    if max_lpa is not None:
        q = q.filter(Opportunity.salary_lpa <= max_lpa)

    if min_required_cgpa is not None:
        q = q.filter(Opportunity.min_cgpa >= min_required_cgpa)

    if max_required_cgpa is not None:
        q = q.filter(Opportunity.min_cgpa <= max_required_cgpa)

    if deadline_from:
        q = q.filter(Opportunity.deadline >= deadline_from)

    if deadline_to:
        q = q.filter(Opportunity.deadline <= deadline_to)

    # No artificial 220-item limit.
    rows = q.order_by(
        Opportunity.posted_at.desc(),
        Opportunity.id.desc()
    ).all()

    return [result(o, c, st) for o, c in rows]


@router.patch("/{opportunity_id}/status")
def update_application_status(
    opportunity_id: int,
    status: str = Query(...),
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    allowed = {
        "Applied",
        "Shortlisted",
        "Interview",
        "Selected",
        "Rejected",
        "Withdrawn",
    }

    normalized = status.strip().title()
    if normalized not in allowed:
        raise HTTPException(
            400,
            f"Status must be one of: {', '.join(sorted(allowed))}",
        )

    st = db.query(Student).filter(Student.user_id == user.id).first()
    if not st:
        raise HTTPException(403, "A student profile is required")

    application = (
        db.query(Application)
        .filter(
            Application.student_id == st.id,
            Application.opportunity_id == opportunity_id,
        )
        .first()
    )

    if not application:
        raise HTTPException(
            404,
            "Apply to this opportunity before tracking its status.",
        )

    application.status = normalized
    db.commit()

    return {
        "id": application.id,
        "opportunity_id": application.opportunity_id,
        "status": application.status,
    }


@router.post("/{opportunity_id}/apply")
def apply(
    opportunity_id: int,
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    st = db.query(Student).filter(Student.user_id == user.id).first()

    if not st:
        raise HTTPException(403, "A student profile is required to apply")

    o = db.get(Opportunity, opportunity_id)

    if not o or not o.active:
        raise HTTPException(404, "Opportunity not found")

    if db.query(Application).filter_by(
        student_id=st.id,
        opportunity_id=o.id
    ).first():
        raise HTTPException(409, "Already saved/applied")

    db.add(Application(
        student_id=st.id,
        opportunity_id=o.id,
    ))

    db.add(RecentAccess(
        user_id=user.id,
        item_type=o.kind,
        item_id=o.id,
        label=o.title,
    ))

    db.commit()

    return {
        "message": "Saved to My Applications",
        "apply_url": o.apply_url or o.source_url,
    }
