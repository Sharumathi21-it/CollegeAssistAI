from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, Student, StudentSkill, Skill, Certification, Project, Application, Opportunity, Company, RecentAccess, Notification
from ..security import current_user
from ..schemas import StudentProfileUpdate

router=APIRouter(prefix="/api/student",tags=["student"])

def get_student(user,db):
    st=db.query(Student).filter(Student.user_id==user.id).first()
    if not st: raise HTTPException(404,"Student profile not found")
    return st

@router.get("/profile")
def profile(user=Depends(current_user),db:Session=Depends(get_db)):
    st=get_student(user,db)
    return {"name":user.name,"email":user.email,"department":st.department,"year":st.year,"cgpa":st.cgpa,"attendance":st.attendance,"skills":[x.skill.name for x in st.skills],"certifications":[x.name for x in st.certifications],"projects":[x.name for x in st.projects]}

@router.put("/profile")
def update_profile(data:StudentProfileUpdate,user=Depends(current_user),db:Session=Depends(get_db)):
    st=get_student(user,db)
    st.department=data.department.strip()
    st.year=data.year.strip()
    st.cgpa=data.cgpa
    st.attendance=data.attendance
    existing={item.skill.name.lower():item for item in st.skills}
    requested={name.lower():name for name in data.skills}
    for key,item in existing.items():
        if key not in requested:
            db.delete(item)
    for key,name in requested.items():
        if key in existing:
            continue
        skill=db.query(Skill).filter(Skill.name.ilike(name)).first()
        if not skill:
            skill=Skill(name=name)
            db.add(skill)
            db.flush()
        db.add(StudentSkill(student_id=st.id,skill_id=skill.id))
    db.commit()
    return profile(user,db)

@router.get("/notifications")
def notifications(user=Depends(current_user),db:Session=Depends(get_db)):
    return [{"id":n.id,"message":n.message,"read":n.read} for n in db.query(Notification).filter(Notification.user_id==user.id).order_by(Notification.created_at.desc()).limit(20)]

@router.get("/recent")
def recent(user=Depends(current_user),db:Session=Depends(get_db)):
    return [{"type":x.item_type,"label":x.label,"accessed_at":x.accessed_at.isoformat()} for x in db.query(RecentAccess).filter(RecentAccess.user_id==user.id).order_by(RecentAccess.accessed_at.desc()).limit(10)]

@router.get("/applications")
def applications(user=Depends(current_user),db:Session=Depends(get_db)):
    st=get_student(user,db)
    rows=db.query(Application,Opportunity,Company).join(Opportunity,Application.opportunity_id==Opportunity.id).join(Company,Opportunity.company_id==Company.id).filter(Application.student_id==st.id).order_by(Application.created_at.desc()).all()
    return [{"id":a.id,"opportunity_id":o.id,"title":o.title,"company":c.name,"kind":o.kind,"status":a.status} for a,o,c in rows]
