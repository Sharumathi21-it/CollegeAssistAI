import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

TRAINING = {
    "profile": ["show my profile", "what is my profile", "my account details", "profile information"],
    "academics": ["what is my cgpa", "show my marks", "my attendance", "academic performance", "semester details"],
    "skills": ["what skills do i have", "show my skills", "my technical skills", "what can i do"],
    "skill_gap": ["what skills am i missing", "show my skill gap", "what should i learn", "skills needed for this role"],
    "career": ["career guidance", "which career suits me", "career roadmap", "what should i become", "i want to become a data scientist", "i want to be a data science specialist", "how do i become a machine learning engineer", "what should i learn next", "give me a learning path"],
    "internship_search": ["find internships", "show internships", "internship opportunities", "internship for python"],
    "internship_eligibility": ["am i eligible for this internship", "can i apply for internship", "why am i not eligible"],
    "job_search": ["find jobs", "show jobs", "job opportunities", "jobs for my skills"],
    "job_eligibility": ["am i eligible for this job", "can i apply for this job", "why am i not eligible for this job"],
    "placement": ["placement status", "placement readiness", "upcoming placement drive", "my placement"],
    "company": ["show companies", "company information", "which companies are hiring"],
    "feedback": ["give feedback", "company feedback", "internship feedback", "my feedback"],
    "notifications": ["show notifications", "any new notifications", "my alerts"],
    "recently_accessed": ["recently viewed", "what did i access recently", "recent activity"],
    "recommendation": ["recommend opportunities", "what should i apply for", "best opportunities for my profile"],
    "admin_analytics": ["show analytics", "how many students", "placement statistics", "system statistics"],
    "portal_help": ["how do i use the portal", "help", "what can i do here", "how does this work"],
}

phrases, labels = [], []
for label, arr in TRAINING.items():
    for p in arr:
        phrases.append(p); labels.append(label)
V = TfidfVectorizer(ngram_range=(1,2), lowercase=True)
X = V.fit_transform(phrases)

SKILLS = ["python","java","javascript","typescript","react","node.js","sql","mysql","mongodb","fastapi","django","flask","machine learning","artificial intelligence","data science","pandas","numpy","scikit-learn","tensorflow","aws","azure","docker","kubernetes","git","power bi","cybersecurity","html","css"]

def classify(text: str):
    q = text.lower().strip()
    scores = cosine_similarity(V.transform([q]), X)[0]
    idx = int(scores.argmax())
    intent, confidence = labels[idx], float(scores[idx])
    if re.search(r"\b(eligible|eligibility|qualify|qualified)\b", q):
        if "intern" in q:
            intent = "internship_eligibility"
        elif re.search(r"\b(job|jobs|role|position)\b", q):
            intent = "job_eligibility"
    keywords = {
        "internship_search": ["internship","internships"],
        "job_search": ["job","jobs","career opportunity"],
        "skill_gap": ["skill gap","missing skill","skills missing"],
        "recommendation": ["recommend","suitable","match","best for me"],
        "placement": ["placement","placed","placement drive"],
    }
    for label, words in keywords.items():
        if any(w in q for w in words):
            if intent not in ("internship_eligibility", "job_eligibility") and (label != "job_search" or "intern" not in q):
                intent = label
    if re.search(r"\b(become|career|roadmap|learning path|learn next|specialist|profession)\b", q):
        if not any(word in q for word in ("job", "jobs", "internship", "internships", "eligible", "eligibility")):
            intent = "career"
    if confidence < 0.12 and intent not in ("internship_search","job_search","skill_gap","recommendation"):
        intent = "portal_help"
    entities = extract_entities(q)
    return intent, round(max(confidence, 0.0), 3), entities

def extract_entities(q: str):
    found = {"skills": [], "locations": [], "companies": [], "year": None}
    for s in SKILLS:
        if re.search(r"(?<![\w])" + re.escape(s) + r"(?![\w])", q):
            found["skills"].append(s)
    location_aliases = {"chennai": ["chennai"], "coimbatore": ["coimbatore"], "madurai": ["madurai"], "bengaluru": ["bangalore", "bengaluru"], "hyderabad": ["hyderabad"], "remote": ["remote"]}
    for canonical, aliases in location_aliases.items():
        if any(re.search(r"(?<!\w)" + re.escape(alias) + r"(?!\w)", q) for alias in aliases):
            found["locations"].append(canonical)
    for y in ["first year","second year","third year","final year","1st year","2nd year","3rd year","4th year"]:
        if y in q:
            found["year"] = y
    return found
