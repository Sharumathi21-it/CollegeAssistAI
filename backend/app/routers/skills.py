from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Student, Opportunity, Company
from ..security import current_user
from ..nlp.matching import match_opportunity

router=APIRouter(prefix="/api/skills",tags=["skills"])

@router.get("/gap")
def gap(user=Depends(current_user),db:Session=Depends(get_db)):
    st=db.query(Student).filter(Student.user_id==user.id).first()
    if not st: raise HTTPException(403,"A student profile is required")
    have={x.skill.name.lower() for x in st.skills}
    required=set()
    for o in db.query(Opportunity).filter(Opportunity.active==True).all():
        required |= {x.strip().lower() for x in o.skills.split(",")}
    missing=sorted(required-have)
    return {"existing":sorted(have),"missing":missing,"total_required":len(required),"coverage":round(len(have&required)/max(1,len(required))*100)}

@router.get("/recommendations")
def recommendations(user=Depends(current_user),db:Session=Depends(get_db)):
    st=db.query(Student).filter(Student.user_id==user.id).first()
    if not st: raise HTTPException(403,"A student profile is required")
    out=[]
    for o in db.query(Opportunity).filter(Opportunity.active==True).all():
        c=db.get(Company,o.company_id)
        score,eligible,missing=match_opportunity([x.skill.name for x in st.skills],st,o)
        if eligible:
            out.append({"id":o.id,"title":o.title,"company":c.name if c else "","kind":o.kind,"match":score,"missing_skills":missing})
    return sorted(out,key=lambda x:x["match"],reverse=True)[:10]
