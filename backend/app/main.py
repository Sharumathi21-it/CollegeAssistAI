from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .database import Base, engine, SessionLocal
from .seed import seed
from .routers import auth, student, opportunities, skills, chat, admin

Base.metadata.create_all(bind=engine)
with SessionLocal() as db:
    seed(db)

app=FastAPI(title="CollegeAssistAI API",version="1.0.0",description="AI/NLP College Assistant")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list({settings.FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"}),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(student.router)
app.include_router(opportunities.router)
app.include_router(skills.router)
app.include_router(chat.router)
app.include_router(admin.router)

@app.get("/")
def root():
    return {"name":"CollegeAssistAI","status":"running","docs":"/docs"}

@app.get("/health")
def health():
    return {"status":"ok"}
