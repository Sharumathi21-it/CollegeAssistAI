# CollegeAssistAI: An AI-Based Multilingual College Helpdesk with Source-Grounded Document Question Answering

A full-stack multilingual college helpdesk for Tamil, English, and Tanglish questions, source-grounded document Q&A, student services, academic context, opportunity matching, applications, and conversational search.

## Stack
- React + Vite + Axios
- FastAPI + SQLAlchemy
- SQLite by default; MySQL supported with DATABASE_URL
- JWT authentication
- TF-IDF + cosine similarity intent classification
- Entity extraction
- Skill matching, eligibility and recommendation
- Student/Admin dashboards
- 500-row English/Tamil/Tanglish college helpdesk QA corpus imported from the supplied workbook
- Student registration and editable academic profile
- Application tracking with eligibility checks
- Internship and job APIs
- Recently accessed activity and notifications

## Run backend (Windows)
```bat
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

API: http://localhost:8000
Swagger: http://localhost:8000/docs

## Run frontend
Open a second terminal:
```bat
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

New students can register in the app and then complete their CGPA, attendance, and skills under **My Profile**. Seeded demo accounts remain available for review.

## Add official college sources

Sign in with an admin account and open **Admin Analytics → Official college documents**. Upload a current PDF, DOCX, TXT, or MD notice, choose its topic, and enter its notice/effective date. The helpdesk extracts searchable text and uses active sources across student chat sessions; PDF page labels are retained for citations. The original upload bytes are not stored. Archive a superseded notice to stop it being used in future answers; its record remains in the database. Upload official attendance rules, exam circulars, fee notices, internship guidelines, and other current student policies before expecting exact college-specific steps, amounts, dates, or application links.

## Local AI chat and file analysis

CollegeAssistAI runs its assistant locally through Ollama. It does not need an API key or a paid model API. Install Ollama, open a terminal, and download the default vision model once:

```powershell
winget install Ollama.Ollama
ollama pull gemma3:4b
```

Then install backend dependencies with `run_backend.bat` (or `pip install -r backend/requirements.txt`) and restart the backend. Set `OLLAMA_MODEL` in `backend/.env` if you want to use a different compatible local model. The default vision model download is about 3.3 GB. It runs locally; speed depends on your computer.

The chat supports images, text-based PDF, DOCX Word files, PPTX presentations, spreadsheets, and text/code files. MP4/WebM videos are sampled into a few frames in the browser. Audio and video speech are transcribed locally with faster-whisper; its transcription model downloads on first use. Original attachment bytes are not retained, but extracted text and analysis notes are stored per user and chat session so follow-up questions can use them. Chat messages and extracted notes are stored in the configured database. Scanned PDFs are handled with local page rendering and vision analysis when the local vision model is installed.

When Ollama is unavailable, the offline chatbot can answer from the imported multilingual college QA corpus, built-in student and opportunity data, a 500-prompt career FAQ, a 530-prompt engineering reference covering 53 core topics, and passages retrieved from uploaded files. The workbook is preserved at `backend/app/data/CollegeAssist_500_Unique_Realistic_Multilingual_QA.xlsx`; the runtime JSON corpus is `backend/app/data/collegeassist_multilingual_qa.json`. Expected-source fields tell students what to verify; they are not copies of official college documents. The chatbot directs students to current official notices for rules, dates, fees, and eligibility.

Use **Download chat** to save the current conversation as a Markdown file.

For a separately hosted API, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL` to the API origin before starting or building the frontend.

## Demo accounts
All use password: `CampusAI@123`

- student1@campusai.local
- student2@campusai.local
- faculty1@campusai.local
- company1@campusai.local
- admin1@campusai.local

## Demo chatbot questions
- Find internships matching my skills
- I know Python and SQL. Find internships in Chennai
- What skills am I missing?
- Show jobs I am eligible for
- What is my CGPA?
- What did I access recently?
- Show my notifications
- What should I learn next?

## MySQL
Create a database named `campusai`, then set:
`DATABASE_URL=mysql+pymysql://root:PASSWORD@localhost:3306/campusai`

The default SQLite mode is intentional so the project can be started without installing MySQL first.

For deployments, configure a stable, unique `JWT_SECRET`, `DATABASE_URL`, and `FRONTEND_URL` in the backend environment. Do not use demo accounts or the automatically generated local development secret in a public deployment.
