"""Small, transparent CollegeAssistAI answers for installations without a local LLM."""

import json
import re
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion
from sklearn.metrics.pairwise import cosine_similarity

from .faq_data import FAQ_DATA


# Project knowledge from the supplied 500-row multilingual workbook. Keep this
# corpus read-only at runtime so chat or account activity can never replace it.
_qa_path = Path(__file__).resolve().parents[1] / "data" / "collegeassist_multilingual_qa.json"
try:
    COLLEGE_QA = json.loads(_qa_path.read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError):
    COLLEGE_QA = []

_qa_questions = []
_qa_records = []
for _record in COLLEGE_QA:
    for _language in ("English", "Tamil", "Tanglish"):
        _question = (_record.get(f"Question_{_language}") or "").strip()
        if _question:
            _qa_questions.append(f"{_record.get('Category', '')} {_record.get('Intent', '')} {_question}")
            _qa_records.append((_record, _language))

_qa_vectorizer = FeatureUnion([
    ("words", TfidfVectorizer(ngram_range=(1, 2), strip_accents="unicode", sublinear_tf=True)),
    ("characters", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), strip_accents="unicode", sublinear_tf=True)),
]) if _qa_questions else None
_qa_matrix = _qa_vectorizer.fit_transform(_qa_questions) if _qa_vectorizer else None


def retrieve_collegeassist_answer(text: str, threshold: float = 0.13) -> dict | None:
    """Retrieve one workbook answer, matching the question's language."""
    if not text or not text.strip() or _qa_vectorizer is None:
        return None
    query = text.strip()
    is_tamil = bool(re.search(r"[\u0b80-\u0bff]", query))
    is_tanglish = bool(re.search(r"\b(enna|epdi|eppadi|eppo|evlo|ethana|ku|la|aagum|venum|irukku|pannanum|panradhu|theriyuma)\b", query.lower()))
    preferred = "Tamil" if is_tamil else "Tanglish" if is_tanglish else "English"
    scores = cosine_similarity(_qa_vectorizer.transform([query]), _qa_matrix)[0]
    # Prefer the answer in the detected language; compare all variants and
    # keep matching by row so spelling differences remain searchable.
    candidates = [(float(score), record, language) for score, (record, language) in zip(scores, _qa_records)]
    score, record, matched_language = max(candidates, key=lambda item: item[0])
    if score < threshold:
        return None
    answer_language = preferred
    answer = (record.get(f"Answer_{answer_language}") or record.get("Answer_English") or "").strip()
    return {
        "answer": answer,
        "category": record.get("Category", "College information"),
        "expected_source": record.get("Expected_Source", "").strip(),
        "grounding_note": record.get("Grounding_Note", "").strip(),
        "score": round(score, 4),
        "language": answer_language,
        "matched_language": matched_language,
    }


# ============================================================
# COLLEGEASSISTAI FAQ KNOWLEDGE BASE
# ============================================================

# FAQ_DATA comes from faq_data.py.
#
# Each item has:
# {
#     "category": "...",
#     "question": "...",
#     "answer": "..."
# }
#
# This allows CollegeAssistAI to use one unified Python knowledge base
# instead of separate JSON files.

FAQ = FAQ_DATA


# ============================================================
# FAQ SEARCH / TF-IDF ENGINE
# ============================================================

_faq_questions = [
    f"{item.get('question', '')} {item.get('category', '')}"
    for item in FAQ
]


_faq_vectorizer = FeatureUnion(
    [
        (
            "words",
            TfidfVectorizer(
                ngram_range=(1, 2),
                strip_accents="unicode",
                sublinear_tf=True,
            ),
        ),
        (
            "characters",
            TfidfVectorizer(
                analyzer="char_wb",
                ngram_range=(3, 5),
                strip_accents="unicode",
                sublinear_tf=True,
            ),
        ),
    ]
)


_faq_matrix = _faq_vectorizer.fit_transform(
    _faq_questions
)


def retrieve_faq_answer(
    text: str,
    threshold: float = 0.24,
) -> str | None:
    """
    Retrieve the most relevant answer from faq_data.py
    for a natural-language student question.

    Example:
        "Explain normalization in DBMS"

    can retrieve an appropriate DBMS FAQ answer.
    """

    if not text or not text.strip():
        return None

    query_vector = _faq_vectorizer.transform(
        [text]
    )

    scores = cosine_similarity(
        query_vector,
        _faq_matrix,
    )[0]

    if len(scores) == 0:
        return None

    best = int(scores.argmax())

    if scores[best] < threshold:
        return None

    return FAQ[best].get("answer")


def retrieve_faq_record(
    text: str,
    threshold: float = 0.24,
) -> dict | None:
    """
    Return the complete matched FAQ record.

    Useful when the application needs:
    - category
    - question
    - answer
    - similarity score
    """

    if not text or not text.strip():
        return None

    query_vector = _faq_vectorizer.transform(
        [text]
    )

    scores = cosine_similarity(
        query_vector,
        _faq_matrix,
    )[0]

    if len(scores) == 0:
        return None

    best = int(scores.argmax())
    score = float(scores[best])

    if score < threshold:
        return None

    record = dict(FAQ[best])
    record["score"] = round(score, 4)

    return record


# ============================================================
# DOCUMENT RETRIEVAL
# ============================================================

def retrieve_document_context(
    question: str,
    documents: list[dict],
    limit: int = 4,
) -> str:
    """
    Return the most relevant bounded passages from files
    uploaded in the current chat.
    """

    passages = []

    for document in documents[-100:]:

        content = (
            document.get("content") or ""
        )[:40000]

        filename = (
            document.get("filename")
            or "uploaded file"
        )

        start = 0

        while start < len(content):

            excerpt = content[
                start:start + 1100
            ].strip()

            if excerpt:
                passages.append(
                    (
                        filename,
                        excerpt,
                    )
                )

            if start + 1100 >= len(content):
                break

            start += 900

    if not passages:
        return ""

    corpus = [question] + [
        excerpt
        for _, excerpt in passages
    ]

    vectorizer = FeatureUnion(
        [
            (
                "words",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    strip_accents="unicode",
                    sublinear_tf=True,
                ),
            ),
            (
                "characters",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    strip_accents="unicode",
                    sublinear_tf=True,
                ),
            ),
        ]
    )

    matrix = vectorizer.fit_transform(
        corpus
    )

    scores = cosine_similarity(
        matrix[0:1],
        matrix[1:],
    )[0]

    selected = []
    seen = set()

    for index in scores.argsort()[::-1]:

        if scores[index] < 0.08:
            break

        filename, excerpt = passages[
            int(index)
        ]

        key = (
            filename,
            excerpt[:160],
        )

        if key in seen:
            continue

        selected.append(
            f"[{filename}]\n{excerpt}"
        )

        seen.add(key)

        if len(selected) >= limit:
            break

    return "\n\n".join(selected)


# ============================================================
# OFFLINE COLLEGEASSISTAI ANSWER ENGINE
# ============================================================

def answer_offline_question(
    text: str,
    skills: list[str] | None = None,
) -> str | None:

    query = re.sub(
        r"\s+",
        " ",
        text.lower(),
    ).strip()

    skill_set = {
        skill.lower()
        for skill in (skills or [])
    }

    # --------------------------------------------------------
    # GREETINGS
    # --------------------------------------------------------

    if re.search(
        r"\b(hi|hello|hey|good morning|good afternoon|good evening)\b",
        query,
    ):
        return (
            "Hi! 👋 I can help you with CollegeAssistAI career "
            "guidance, academic concepts, skills, "
            "internships, jobs, placements, applications, "
            "and career opportunities. You can also ask "
            "technical questions in areas such as DBMS, "
            "DSA, OS, COA, CN, C, C++, Java, Python, "
            "and Web Development."
        )

    # --------------------------------------------------------
    # THANK YOU
    # --------------------------------------------------------

    if re.search(
        r"\b(thank you|thanks|thx)\b",
        query,
    ):
        return (
            "You're welcome! 😊 "
            "Ask me about academics, skills, internships, "
            "jobs, placements, or career guidance whenever "
            "you need help."
        )

    # --------------------------------------------------------
    # DATA SCIENCE CAREER PATH
    # --------------------------------------------------------

    if (
        re.search(
            r"\b(data science|data scientist|data science specialist|data analytics|ds)\b",
            query,
        )
        and re.search(
            r"\b(want to|become|career|roadmap|learn|learning path|skills do i need|what should i learn|specialist)\b",
            query,
        )
    ):

        have = [
            name
            for name in (
                "Python",
                "SQL",
                "Pandas",
                "NumPy",
                "statistics",
                "data visualization",
                "machine learning",
            )
            if name.lower() in skill_set
        ]

        if not have:
            next_step = (
                "Start with Python and SQL, then learn "
                "NumPy and Pandas."
            )
        else:
            next_step = (
                f"You already list {', '.join(have)}. "
                "Build on that with the next missing items "
                "in this path."
            )

        return (
            f"A practical data science path: {next_step} "
            "Next, study descriptive statistics and probability; "
            "clean and explore real datasets with Pandas; "
            "create charts with Matplotlib or Seaborn; then "
            "learn scikit-learn, train/test splits, model "
            "evaluation, and feature engineering. Build two "
            "portfolio projects with a clear question, clean "
            "notebook, results, and README."
        )

    # --------------------------------------------------------
    # MACHINE LEARNING
    # --------------------------------------------------------

    if re.search(
        r"\b(machine learning|ml model|supervised learning)\b",
        query,
    ):

        return (
            "Machine learning uses examples to fit a model "
            "that predicts or groups new data. A good beginner "
            "workflow is: define the prediction target, split "
            "data into train and test sets, build a simple "
            "baseline, fit a model, compare suitable metrics, "
            "inspect errors, and document limitations. "
            "Start with scikit-learn and a small tabular dataset."
        )

    # --------------------------------------------------------
    # NATURAL LANGUAGE PROCESSING
    # --------------------------------------------------------

    if re.search(
        r"\b(natural language processing|\bnlp\b)\b",
        query,
    ):

        return (
            "Natural Language Processing (NLP) is a field of "
            "AI that enables computers to process and understand "
            "human language. Common tasks include intent "
            "classification, entity extraction, text "
            "classification, information retrieval, and "
            "language generation. CollegeAssistAI uses NLP-based "
            "retrieval to answer academic and career questions."
        )

    # --------------------------------------------------------
    # PYTHON / PANDAS / NUMPY
    # --------------------------------------------------------

    if (
        re.search(
            r"\b(python|pandas|numpy)\b",
            query,
        )
        and re.search(
            r"\b(explain|learn|start|what is|how do|how can)\b",
            query,
        )
    ):

        return (
            "For Python-based development, start with variables, "
            "conditions, loops, functions, lists, tuples, "
            "dictionaries, sets, file handling, exceptions, "
            "and modules. Then use NumPy for numerical arrays "
            "and Pandas for filtering, cleaning, grouping, "
            "joining, and summarizing tabular data. Practice "
            "with real datasets rather than only syntax examples."
        )

    # --------------------------------------------------------
    # SQL / DATABASE
    # --------------------------------------------------------

    if (
        re.search(
            r"\b(sql|database|dbms|mysql)\b",
            query,
        )
        and re.search(
            r"\b(explain|learn|start|what is|how do|how can)\b",
            query,
        )
    ):

        return (
            "A useful DBMS and SQL learning order is: "
            "relational concepts, keys, constraints, SELECT, "
            "WHERE, ORDER BY, GROUP BY, aggregate functions, "
            "joins, subqueries, normalization, indexes, "
            "transactions, concurrency control, and recovery. "
            "Practice by querying related tables and checking "
            "that joins do not unintentionally duplicate rows."
        )

    # --------------------------------------------------------
    # PROJECT IDEAS
    # --------------------------------------------------------

    if re.search(
        r"\b(project ideas?|portfolio project)\b",
        query,
    ):

        return (
            "Choose a project with a clear user problem. "
            "For your career portfolio, useful ideas include "
            "a student attendance dashboard, internship skill "
            "matcher, placement analytics system, course "
            "recommendation platform, or NLP-based student "
            "assistant. Include a README, architecture, "
            "sample data, setup instructions, screenshots, "
            "and limitations."
        )

    # --------------------------------------------------------
    # RESUME / CV / INTERVIEW
    # --------------------------------------------------------

    if re.search(
        r"\b(resume|cv|interview)\b",
        query,
    ):

        return (
            "For a student resume, keep the content focused "
            "on education, technical skills, projects, "
            "internships, certifications, and achievements. "
            "For projects, explain the problem, technologies "
            "used, your contribution, and measurable results. "
            "For interviews, be prepared to explain your "
            "projects and core technical fundamentals clearly."
        )

    # --------------------------------------------------------
    # API / FASTAPI / BACKEND
    # --------------------------------------------------------

    if (
        re.search(
            r"\b(api|fastapi|backend)\b",
            query,
        )
        and re.search(
            r"\b(explain|learn|start|what is|how do)\b",
            query,
        )
    ):

        return (
            "A backend API receives a request, validates its "
            "input, performs application logic, accesses data "
            "when needed, and returns a response. With FastAPI, "
            "you can define routes, Pydantic request models, "
            "authentication, database operations, error handling, "
            "and automatically generated Swagger documentation."
        )

    # --------------------------------------------------------
    # GENERAL HELP
    # --------------------------------------------------------

    if re.search(
        r"\b(what can you do|how can you help|help me)\b",
        query,
    ):

        return (
            "I can help with academic concepts, technical "
            "questions, skills, skill-gap analysis, internships, "
            "jobs, placements, applications, career paths, "
            "resume preparation, interview preparation, and "
            "opportunity matching. Ask your question naturally."
        )

    # --------------------------------------------------------
    # UNIFIED FAQ KNOWLEDGE BASE
    # --------------------------------------------------------

    return retrieve_faq_answer(text)
