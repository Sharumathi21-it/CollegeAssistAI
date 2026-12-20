from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from sqlalchemy import inspect, text
from .models import User, Student, Skill, StudentSkill, Certification, Project, Company, Opportunity, Notification, Application
from .security import hash_password

DEMO_PASSWORD = "CampusAI@123"
DATASET_TARGET = 720

PORTALS = [
    ("Indeed", "https://in.indeed.com/jobs?q={q}&l=India"),
    ("Naukri", "https://www.naukri.com/{slug}-jobs"),
    ("LinkedIn", "https://www.linkedin.com/jobs/search/?keywords={q}&location=India"),
    ("Internshala", "https://internshala.com/internships/{slug}-internship/"),
    ("Government", "https://www.ncs.gov.in/Pages/Search.aspx"),
]

DOMAINS = {
    "Software Development": ("Software Engineer", "Python,Java,Git,SQL", 6.5, 12.0),
    "Full Stack": ("Full Stack Developer", "React,JavaScript,Python,SQL,Git", 6.5, 10.0),
    "Frontend": ("Frontend Developer", "React,JavaScript,HTML,CSS,Git", 6.0, 8.0),
    "Backend": ("Backend Developer", "Python,FastAPI,SQL,Git", 6.5, 9.0),
    "Data Science": ("Data Scientist", "Python,SQL,Data Science,Machine Learning", 7.0, 12.0),
    "Machine Learning": ("ML Engineer", "Python,Machine Learning,SQL,Git", 7.0, 13.0),
    "Data Analytics": ("Data Analyst", "Python,SQL,Power BI,Data Science", 6.5, 7.5),
    "Cloud & DevOps": ("Cloud DevOps Engineer", "AWS,Docker,Git,Python", 6.5, 10.0),
    "Cybersecurity": ("Cybersecurity Analyst", "Cybersecurity,Python,SQL,Git", 7.0, 9.0),
    "Java Development": ("Java Developer", "Java,SQL,Git,JavaScript", 6.5, 8.5),
    "QA & Testing": ("QA Automation Engineer", "Python,Java,Git,SQL", 6.0, 7.0),
    "Embedded & IoT": ("Embedded IoT Engineer", "C,C++,Python,Git", 6.5, 8.0),
}

LOCATIONS = [
    "Bengaluru", "Chennai", "Hyderabad", "Pune", "Mumbai",
    "Gurugram", "Noida", "Coimbatore", "Kochi", "Remote", "India"
]

# These SAME companies are deliberately used for both jobs and internships.
COMPANIES = [
    "TechNova", "DataSphere", "CloudWorks", "CodeCraft",
    "NextGen Systems", "DigitalEdge", "Innovate Labs",
    "Engineering Hub", "Talent Network", "CareerBridge",
    "Vertex Technologies", "Apex Digital"
]

def _migrate_sqlite(db: Session):
    if db.bind.dialect.name != "sqlite":
        return

    cols = {c["name"] for c in inspect(db.bind).get_columns("opportunities")}
    additions = {
        "domain": "VARCHAR(120) DEFAULT ''",
        "salary_lpa": "FLOAT DEFAULT 0",
        "posted_at": "DATETIME",
        "source": "VARCHAR(60) DEFAULT 'CollegeAssistAI'",
        "source_url": "VARCHAR(1000) DEFAULT ''",
        "apply_url": "VARCHAR(1000) DEFAULT ''",
        "source_verified": "BOOLEAN DEFAULT 0",
    }

    for name, sql_type in additions.items():
        if name not in cols:
            db.execute(text(f"ALTER TABLE opportunities ADD COLUMN {name} {sql_type}"))
    db.commit()

def _ensure_core(db: Session):
    skill_names = [
        "Python", "SQL", "React", "Java", "JavaScript", "FastAPI",
        "Django", "Machine Learning", "Data Science", "AWS", "Docker",
        "Git", "Power BI", "Cybersecurity", "HTML", "CSS", "C", "C++"
    ]

    skills = {}
    for name in skill_names:
        s = db.query(Skill).filter(Skill.name == name).first()
        if not s:
            s = Skill(name=name)
            db.add(s)
            db.flush()
        skills[name.lower()] = s

    student_user = db.query(User).filter(
        User.email == "student1@campusai.local"
    ).first()

    if not student_user:
        student_user = User(
            name="Student One",
            email="student1@campusai.local",
            password_hash=hash_password(DEMO_PASSWORD),
            role="student",
        )
        db.add(student_user)
        db.flush()

    st = db.query(Student).filter(Student.user_id == student_user.id).first()

    if not st:
        st = Student(
            user_id=student_user.id,
            department="Information Technology",
            year="Third Year",
            cgpa=8.4,
            attendance=91.0,
            bio="Student profile",
        )
        db.add(st)
        db.flush()

        for x in ["python", "sql", "react", "fastapi", "git"]:
            db.add(StudentSkill(student_id=st.id, skill_id=skills[x].id))

        db.add(Certification(
            student_id=st.id,
            name="Python Programming",
            issuer="Campus Learning Hub",
        ))
        db.add(Project(
            student_id=st.id,
            name="Student Analytics Portal",
            description="Academic and placement analytics project.",
        ))
        db.add(Notification(
            user_id=student_user.id,
            message="Welcome to CollegeAssistAI. Explore your multilingual college helpdesk and student services.",
        ))

    db.commit()

def _portal_url(portal, title, domain):
    import urllib.parse

    q = urllib.parse.quote_plus(f"{title} {domain}")
    slug = (
        domain.lower()
        .replace("&", "and")
        .replace(" ", "-")
    )

    templates = dict(PORTALS)
    return templates[portal].format(q=q, slug=slug)

def _seed_opportunities(db: Session):
    # Rebuild only the generated opportunity catalogue.
    # User profiles and authentication data remain untouched.
    existing = db.query(Opportunity).count()

    if existing >= DATASET_TARGET:
        # Keep the catalogue only if internships already use the four requested portals.
        allowed_internship_sources = {"Government", "Internshala", "LinkedIn", "Naukri"}
        current_sources = {
            row[0] for row in db.query(Opportunity.source)
            .filter(Opportunity.kind == "internship")
            .distinct()
            .all()
            if row[0]
        }
        if current_sources and current_sources.issubset(allowed_internship_sources):
            return

    db.query(Application).delete()
    db.query(Opportunity).delete()

    # Remove only companies created by this seed catalogue.
    db.query(Company).filter(
        Company.user_id == None
    ).delete(synchronize_session=False)

    db.commit()

    company_rows = []

    for i, name in enumerate(COMPANIES):
        company = Company(
            name=name,
            location=LOCATIONS[i % len(LOCATIONS)],
            verified=True,
        )
        db.add(company)
        db.flush()
        company_rows.append(company)

    now = datetime.utcnow()
    domains = list(DOMAINS.items())

    # Exactly the same company pool is used for both kinds.
    # Internships use ONLY Government, Internshala, LinkedIn and Naukri.
    # Jobs can use the broader multi-portal pool.
    for kind_index, kind in enumerate(["internship", "job"]):
        record_index = 0
        portal_names = (
            ["Government", "Internshala", "LinkedIn", "Naukri"]
            if kind == "internship"
            else [p[0] for p in PORTALS]
        )

        for company_index, company in enumerate(company_rows):
            for domain_index, (domain, data) in enumerate(domains):
                base_title, skills, cgpa, base_lpa = data

                for variant in range(5):
                    i = (
                        kind_index * 360
                        + company_index * 60
                        + domain_index * 5
                        + variant
                    )

                    portal = portal_names[i % len(portal_names)]
                    location = LOCATIONS[(company_index + domain_index + variant) % len(LOCATIONS)]

                    posted = now - timedelta(days=(i * 3) % 365)
                    deadline = posted + timedelta(days=30 + (i % 60))

                    if kind == "job":
                        level = ["Graduate", "Junior", "Associate", "Engineer", "Trainee"][variant]
                        title = f"{base_title} - {level}"
                        lpa = round(base_lpa + ((variant + domain_index) % 8) * 0.5, 1)
                        pay = f"₹{lpa:g} LPA"
                        year = "Final Year,Graduate"
                    else:
                        title = f"{base_title} Intern"
                        # Internship cards show stipend, not LPA.
                        lpa = 0
                        pay = f"₹{10 + ((domain_index + variant) % 26)},000/month"
                        year = "Third Year,Final Year"

                    url = _portal_url(portal, title, domain)

                    db.add(Opportunity(
                        company_id=company.id,
                        kind=kind,
                        title=title,
                        description=(
                            f"{domain} opportunity indexed for CollegeAssistAI matching. "
                            "Open the source portal to verify the latest vacancy details "
                            "before applying."
                        ),
                        skills=skills,
                        department="Engineering,Information Technology,Computer Science",
                        domain=domain,
                        min_cgpa=round(cgpa + ((variant + domain_index) % 3) * 0.25, 1),
                        year=year,
                        location=location,
                        mode=["On-site", "Hybrid", "Remote"][i % 3],
                        stipend_or_salary=pay,
                        salary_lpa=lpa,
                        posted_at=posted,
                        deadline=deadline.strftime("%Y-%m-%d"),
                        source=portal,
                        source_url=url,
                        apply_url=url,
                        source_verified=False,
                        active=True,
                    ))
                    record_index += 1

    db.commit()

def seed(db: Session):
    _migrate_sqlite(db)
    _ensure_core(db)
    _seed_opportunities(db)
