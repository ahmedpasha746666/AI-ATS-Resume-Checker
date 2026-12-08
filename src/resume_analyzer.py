"""Rule-based ATS formatting checks. Fast, deterministic, no LLM needed.

Each check returns pass / warn / fail with a short explanation, and the
weighted result becomes the "Formatting" score.
"""
import re

SECTION_PATTERNS = {
    "summary": r"(professional\s+)?summary|profile|objective|about\s+me",
    "experience": r"(work|professional|relevant)?\s*experience|employment(\s+history)?|work\s+history|career\s+history",
    "education": r"education|academic(\s+background)?|qualifications",
    "skills": r"(technical\s+|core\s+|key\s+)?skills|competencies|technologies|tech\s+stack|expertise",
    "projects": r"(personal\s+|key\s+)?projects",
    "certifications": r"certifications?|licen[cs]es|courses|training",
}

ACTION_VERBS = {
    "achieved", "architected", "automated", "built", "championed", "collaborated", "configured",
    "created", "cut", "decreased", "delivered", "deployed", "designed", "developed", "directed",
    "drove", "enabled", "engineered", "established", "executed", "expanded", "generated", "grew",
    "guided", "implemented", "improved", "increased", "integrated", "introduced", "launched", "led",
    "maintained", "managed", "mentored", "migrated", "modernized", "negotiated", "optimized",
    "orchestrated", "organized", "oversaw", "owned", "pioneered", "planned", "produced", "programmed",
    "reduced", "redesigned", "refactored", "resolved", "restructured", "scaled", "secured",
    "shipped", "simplified", "spearheaded", "streamlined", "strengthened", "supervised", "trained",
    "transformed", "tested", "analyzed", "analysed", "coordinated", "authored", "boosted", "accelerated",
}

WEAK_PHRASES = [
    "responsible for", "duties included", "worked on", "helped with", "assisted with",
    "tasked with", "involved in", "participated in",
]

BULLET_RE = re.compile(r"^\s*([•●▪◦‣⁃–—\-*•·▪►✓]|\d+[.)])\s+")
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"(\+?\d[\d\s().-]{7,}\d)")
LINK_RE = re.compile(r"(linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com|portfolio|https?://)", re.I)
METRIC_RE = re.compile(r"(\d+(\.\d+)?\s?(%|percent|x\b|k\b|m\b|million|billion|hrs?|hours|users|customers|clients))|([$€£₹]\s?\d)|(\b\d{2,}\b)", re.I)
PRONOUN_RE = re.compile(r"\b(I|me|my|myself)\b")


def _lines(text):
    return [ln.strip() for ln in text.split("\n") if ln.strip()]


def _detect_sections(lines):
    found = set()
    for line in lines:
        # A heading is a short line, optionally ending with ':'
        if len(line) > 40:
            continue
        candidate = line.rstrip(":").strip().lower()
        for name, pattern in SECTION_PATTERNS.items():
            if re.fullmatch(rf"\W*({pattern})\W*", candidate):
                found.add(name)
    return found


def _check(id_, label, status, detail, weight):
    return {"id": id_, "label": label, "status": status, "detail": detail, "weight": weight}


def analyze_resume(text):
    """Return {"score": 0-100, "checks": [...], "stats": {...}, "sections": [...]}."""
    lines = _lines(text)
    words = re.findall(r"\b[\w'+#.-]+\b", text)
    word_count = len(words)
    sections = _detect_sections(lines)

    bullet_lines = [ln for ln in lines if BULLET_RE.match(ln)]
    content_lines = bullet_lines or [ln for ln in lines if len(ln.split()) >= 6]

    def first_word(line):
        stripped = BULLET_RE.sub("", line).strip()
        m = re.match(r"[A-Za-z]+", stripped)
        return m.group(0).lower() if m else ""

    action_lines = [ln for ln in content_lines if first_word(ln) in ACTION_VERBS]
    metric_lines = [ln for ln in content_lines if METRIC_RE.search(ln)]
    lower = text.lower()
    weak_hits = sorted({p for p in WEAK_PHRASES if p in lower})
    pronoun_hits = len(PRONOUN_RE.findall(text))
    has_email = bool(EMAIL_RE.search(text))
    has_phone = bool(PHONE_RE.search(text))
    has_link = bool(LINK_RE.search(text))
    odd_chars = len(re.findall(r"[^\x00-\x7FÀ-ɏ‐-‧€£₹•●▪◦►✓]", text))
    odd_ratio = odd_chars / max(1, len(text))

    checks = []

    # Contact details
    contact_found = [n for n, ok in (("email", has_email), ("phone", has_phone), ("profile link", has_link)) if ok]
    missing_contact = [n for n in ("email", "phone", "profile link") if n not in contact_found]
    if has_email and has_phone:
        checks.append(_check("contact", "Contact details", "pass" if has_link else "warn",
                             "Email and phone found." + ("" if has_link else " Add a LinkedIn / GitHub / portfolio link."), 2))
    else:
        checks.append(_check("contact", "Contact details", "fail",
                             f"Missing: {', '.join(missing_contact)}. Recruiters and ATS need these at the top.", 2))

    # Standard sections
    core = ["experience", "education", "skills"]
    missing_core = [s for s in core if s not in sections]
    if not missing_core:
        checks.append(_check("sections", "Standard section headings", "pass",
                             f"Found: {', '.join(sorted(sections))}.", 3))
    else:
        checks.append(_check("sections", "Standard section headings", "fail" if len(missing_core) > 1 else "warn",
                             f"Could not find clear headings for: {', '.join(missing_core)}. Use plain titles like 'Experience', 'Education', 'Skills'.", 3))

    checks.append(_check("summary", "Professional summary",
                         "pass" if "summary" in sections else "warn",
                         "Summary section present." if "summary" in sections
                         else "Add a 2–3 line summary that mirrors the job title and top skills.", 1))

    # Length
    if 350 <= word_count <= 1100:
        checks.append(_check("length", "Resume length", "pass", f"{word_count} words — a good length.", 2))
    elif word_count < 350:
        checks.append(_check("length", "Resume length", "fail" if word_count < 200 else "warn",
                             f"Only {word_count} words. Add detail on impact, tools and results.", 2))
    else:
        checks.append(_check("length", "Resume length", "warn" if word_count <= 1500 else "fail",
                             f"{word_count} words. Trim to the most relevant 1–2 pages.", 2))

    # Bullets
    if len(bullet_lines) >= 6:
        checks.append(_check("bullets", "Bullet points", "pass", f"{len(bullet_lines)} bullet points — easy to scan.", 1))
    else:
        checks.append(_check("bullets", "Bullet points", "warn",
                             "Few bullet points detected. Break experience into short, scannable bullets.", 1))

    # Quantified impact
    n_metrics = len(metric_lines)
    checks.append(_check("metrics", "Quantified achievements",
                         "pass" if n_metrics >= 5 else "warn" if n_metrics >= 2 else "fail",
                         f"{n_metrics} lines include numbers or metrics." +
                         ("" if n_metrics >= 5 else " Add results like '% faster', '$ saved', 'users served'."), 3))

    # Action verbs
    ratio = len(action_lines) / max(1, len(content_lines))
    checks.append(_check("verbs", "Strong action verbs",
                         "pass" if ratio >= 0.5 else "warn" if ratio >= 0.25 else "fail",
                         f"{len(action_lines)} of {len(content_lines)} bullets start with an action verb." +
                         ("" if ratio >= 0.5 else " Start bullets with verbs like Led, Built, Reduced."), 2))

    # Weak phrases
    checks.append(_check("weak_phrases", "Weak / passive phrases",
                         "pass" if not weak_hits else "warn",
                         "No weak phrases found." if not weak_hits
                         else f"Replace: {', '.join(repr(p) for p in weak_hits)} with outcome-focused verbs.", 1))

    # Pronouns
    checks.append(_check("pronouns", "First-person pronouns",
                         "pass" if pronoun_hits <= 2 else "warn",
                         "Written in a neutral, resume-style voice." if pronoun_hits <= 2
                         else f"{pronoun_hits} uses of I/me/my. Resumes usually omit pronouns.", 1))

    # Parse quality (tables, icons, columns often extract as junk characters)
    checks.append(_check("parsing", "Machine readability",
                         "pass" if odd_ratio < 0.01 else "warn" if odd_ratio < 0.04 else "fail",
                         "Text extracted cleanly — ATS can read this file." if odd_ratio < 0.01
                         else "Unusual characters found. Icons, tables or multi-column layouts may confuse ATS parsers.", 2))

    points = {"pass": 1.0, "warn": 0.5, "fail": 0.0}
    total_weight = sum(c["weight"] for c in checks)
    score = round(100 * sum(points[c["status"]] * c["weight"] for c in checks) / total_weight)

    stats = {
        "word_count": word_count,
        "estimated_pages": max(1, round(word_count / 500)),
        "bullet_points": len(bullet_lines),
        "quantified_bullets": n_metrics,
        "action_verb_bullets": len(action_lines),
        "sections_found": sorted(sections),
        "has_email": has_email,
        "has_phone": has_phone,
        "has_profile_link": has_link,
    }
    return {"score": score, "checks": checks, "stats": stats}
