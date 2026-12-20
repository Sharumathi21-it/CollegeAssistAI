def normalize(items):
    return {x.strip().lower() for x in items if x and x.strip()}

def match_opportunity(student_skills, student, opp, requested_skills=None):
    required = normalize(opp.skills.split(","))
    have = normalize(student_skills)
    matched = required & have
    missing = sorted(required - have)
    score = int(round((len(matched) / len(required) * 100), 0)) if required else 100
    eligible = bool(student) and student.cgpa >= opp.min_cgpa
    if student and opp.department and student.department.lower() not in opp.department.lower() and "all" not in opp.department.lower():
        eligible = False
    if student and opp.year and "all" not in opp.year.lower():
        eligible = eligible and any(_year_key(y) == _year_key(student.year) for y in opp.year.split(","))
    if requested_skills:
        score = min(score, int(round(len(normalize(requested_skills) & required) / max(1, len(normalize(requested_skills))) * 100)))
    return score, eligible, missing

def _year_key(value):
    value = value.strip().lower()
    aliases = {
        "1st year": "first", "first year": "first", "1st": "first", "first": "first",
        "2nd year": "second", "second year": "second", "2nd": "second", "second": "second",
        "3rd year": "third", "third year": "third", "3rd": "third", "third": "third",
        "4th year": "final", "final year": "final", "4th": "final", "final": "final",
    }
    return aliases.get(value, value)
