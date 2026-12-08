"""Main ATS pipeline.

    check_resume(resume_text, jd_text, on_progress=None) -> dict

Steps
  1. Semantic match   – embed resume + JD chunks, best cosine match per JD chunk
  2. Formatting       – rule-based ATS checks (src/resume_analyzer.py)
  3. AI analysis      – LLM (OpenAI or Groq) returns keywords, fit scores, strengths, gaps, suggestions
  4. Verification     – every keyword the LLM reports is re-checked against the resume text
  5. Overall score    – weighted blend of keywords, semantic, AI fit and formatting
"""
import hashlib
import json
import logging
import re
import time
from collections import OrderedDict
from threading import Lock

from src import config
from src.data_loader import chunk_text
from src.llm import PROVIDER_LABELS, LLMNotConfigured, get_llm
from src.resume_analyzer import analyze_resume
from src.vector_store import best_matches

log = logging.getLogger("ats")

LLM_PROMPT = """You are a senior technical recruiter and an ATS (Applicant Tracking System) screening engine.
Compare the RESUME against the JOB DESCRIPTION and respond with ONE JSON object, nothing else.

JSON shape (all keys required):
{{
  "job_title": "<role title from the JD, short>",
  "candidate_title": "<candidate's current or most recent title, short>",
  "summary": "<2-3 sentence honest verdict on fit for this specific job>",
  "experience": {{
    "required_years": <number or null>,
    "candidate_years": <number or null>,
    "verdict": "<one of: below, meets, exceeds, unknown>"
  }},
  "scores": {{
    "skills": <0-100, how well hard/technical skills match>,
    "experience": <0-100, relevance and level of work experience>,
    "education": <0-100, education/certification fit; 70 if JD has no requirement>,
    "role_alignment": <0-100, how closely past roles match this role's responsibilities>
  }},
  "keywords": [
    {{"keyword": "<skill, tool, qualification or domain term from the JD>",
      "category": "<one of: hard_skill, tool, soft_skill, certification, domain>",
      "importance": "<one of: high, medium, low>",
      "found": <true if the resume shows this skill, even with different wording>}}
  ],
  "strengths": ["<3-5 short, specific points>"],
  "gaps": ["<3-5 short, specific points>"],
  "suggestions": [
    {{"text": "<concrete, actionable edit to the resume>", "priority": "<high, medium or low>"}}
  ],
  "bullet_rewrites": [
    {{"before": "<a weak line copied from the resume>", "after": "<stronger rewrite using JD keywords and a metric placeholder if needed>"}}
  ]
}}

Rules:
- Extract 12-25 keywords that matter most for this JD; use the JD's own wording.
- Mark importance "high" for must-haves / repeated requirements.
- 4-6 suggestions, 2-3 bullet_rewrites. Never invent experience the candidate does not have.
- Be calibrated: a weak match must get low scores.
- Refer to the person as "the candidate" or by name. Never use gendered pronouns (he/she/him/her).

RESUME:
<<<
{resume_text}
>>>

JOB DESCRIPTION:
<<<
{jd_text}
>>>
"""

IMPORTANCE_WEIGHT = {"high": 3, "medium": 2, "low": 1}
VALID_CATEGORIES = {"hard_skill", "tool", "soft_skill", "certification", "domain"}

_cache = OrderedDict()
_cache_lock = Lock()


# --------------------------------------------------------------------------- helpers
def _noop(*_args, **_kwargs):
    pass


def _clamp(value, lo=0, hi=100):
    try:
        return max(lo, min(hi, round(float(value))))
    except (TypeError, ValueError):
        return None


def _parse_llm_json(raw_text):
    """Parse the model's reply; tolerate ``` fences or stray text around the object."""
    text = (raw_text or "").strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start != -1 and end > start:
            return json.loads(text[start:end + 1])
        raise


def _keyword_in_text(keyword, text_lower):
    """Whole-word, case-insensitive match that also works for terms like C++, .NET, Node.js."""
    kw = keyword.strip().lower()
    if not kw:
        return False
    # Tolerate simple plurals: "microservices" matches "microservice" and vice versa.
    if re.fullmatch(r"[a-z][a-z\- ]{2,}", kw):
        if kw.endswith("s") and not kw.endswith("ss"):
            kw = kw[:-1]
        suffix = r"(?:s|es)?"
    else:
        suffix = ""
    pattern = r"(?<![a-z0-9])" + re.escape(kw).replace(r"\ ", r"[\s\-/]*") + suffix + r"(?![a-z0-9])"
    return re.search(pattern, text_lower) is not None


def _as_str_list(value, limit=8):
    if not isinstance(value, list):
        return []
    return [str(v).strip() for v in value if str(v).strip()][:limit]


# --------------------------------------------------------------------------- steps
def _semantic_analysis(resume_text, jd_text):
    resume_chunks = chunk_text(resume_text, metadata={"source": "resume"})
    jd_chunks = chunk_text(jd_text, metadata={"source": "job_description"})
    matches = best_matches(resume_chunks, jd_chunks)
    if not matches:
        return 0, []

    coverage = []
    for i, (score, r_idx) in enumerate(matches):
        coverage.append({
            "index": i + 1,
            "score": round(score * 100),
            "jd_excerpt": _snippet(jd_chunks[i].page_content),
            "resume_excerpt": _snippet(resume_chunks[r_idx].page_content),
        })
    avg = sum(s for s, _ in matches) / len(matches)
    return round(avg * 100), coverage


def _snippet(text, n=220):
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1].rsplit(" ", 1)[0] + "…"


def _llm_analysis(resume_text, jd_text):
    prompt = LLM_PROMPT.format(
        resume_text=resume_text[: config.LLM_RESUME_CHARS],
        jd_text=jd_text[: config.LLM_JD_CHARS],
    )
    last_error = None
    use_temperature = True
    # Attempt 1: JSON mode. Attempt 2: plain mode (some models reject response_format).
    # If the model rejects a custom temperature (some reasoning models do), it is dropped.
    for json_mode in (True, False):
        for _ in range(2):
            try:
                response = get_llm(json_mode=json_mode, use_temperature=use_temperature).invoke(prompt)
                return _parse_llm_json(response.content)
            except LLMNotConfigured:
                raise
            except Exception as exc:  # network, rate limit, bad JSON...
                last_error = exc
                log.warning("LLM attempt (json_mode=%s, temperature=%s) failed: %s", json_mode, use_temperature, exc)
                if use_temperature and "temperature" in str(exc).lower():
                    use_temperature = False
                    continue  # retry the same mode without temperature
                break
    raise RuntimeError(f"AI analysis failed: {last_error}")


def _normalise_keywords(raw_keywords, resume_text):
    resume_lower = resume_text.lower()
    seen, result = set(), []
    for item in raw_keywords if isinstance(raw_keywords, list) else []:
        if isinstance(item, str):
            item = {"keyword": item}
        if not isinstance(item, dict):
            continue
        kw = str(item.get("keyword", "")).strip()
        if not kw or kw.lower() in seen:
            continue
        seen.add(kw.lower())
        category = str(item.get("category", "hard_skill")).lower()
        importance = str(item.get("importance", "medium")).lower()
        exact = _keyword_in_text(kw, resume_lower)
        llm_found = bool(item.get("found"))
        # Exact text match always wins; otherwise trust the LLM's synonym judgement.
        match_type = "exact" if exact else "semantic" if llm_found else "missing"
        result.append({
            "keyword": kw,
            "category": category if category in VALID_CATEGORIES else "hard_skill",
            "importance": importance if importance in IMPORTANCE_WEIGHT else "medium",
            "found": match_type != "missing",
            "match_type": match_type,
        })
    order = {"high": 0, "medium": 1, "low": 2}
    result.sort(key=lambda k: (order[k["importance"]], not k["found"], k["keyword"].lower()))
    return result


def _keyword_score(keywords):
    if not keywords:
        return None
    total = sum(IMPORTANCE_WEIGHT[k["importance"]] for k in keywords)
    got = sum(IMPORTANCE_WEIGHT[k["importance"]] * (1.0 if k["match_type"] == "exact" else 0.85)
              for k in keywords if k["found"])
    return round(100 * got / total)


def _ai_fit_score(scores):
    weights = {"skills": 0.35, "experience": 0.35, "role_alignment": 0.2, "education": 0.1}
    present = {k: v for k, v in scores.items() if v is not None and k in weights}
    if not present:
        return None
    w = sum(weights[k] for k in present)
    return round(sum(present[k] * weights[k] for k in present) / w)


def _overall(components):
    available = {k: v for k, v in components.items() if v is not None}
    weight = sum(config.SCORE_WEIGHTS[k] for k in available)
    if not weight:
        return 0
    return round(sum(v * config.SCORE_WEIGHTS[k] for k, v in available.items()) / weight)


def _rating(score):
    if score >= 80:
        return "Excellent"
    if score >= 65:
        return "Good"
    if score >= 50:
        return "Fair"
    return "Needs work"


# --------------------------------------------------------------------------- main
def check_resume(resume_text, jd_text, on_progress=None):
    """Run the full ATS check. `on_progress(stage, message, percent)` is called as work advances."""
    progress = on_progress or _noop
    started = time.perf_counter()

    cache_key = hashlib.sha256(f"{config.LLM_PROVIDER}\x00{config.LLM_MODEL}\x00{resume_text}\x00{jd_text}".encode()).hexdigest()
    with _cache_lock:
        if cache_key in _cache:
            _cache.move_to_end(cache_key)
            progress("done", "Loaded from cache", 100)
            return {**_cache[cache_key], "cached": True}

    warnings = []

    progress("semantic", "Embedding resume and job description", 20)
    semantic_score, coverage = _semantic_analysis(resume_text, jd_text)

    progress("format", "Running ATS formatting checks", 40)
    formatting = analyze_resume(resume_text)

    progress("llm", "AI recruiter is reviewing your resume", 55)
    try:
        analysis = _llm_analysis(resume_text, jd_text)
    except Exception as exc:
        log.error("LLM analysis unavailable: %s", exc)
        warnings.append(f"AI analysis unavailable ({exc}). Scores shown use semantic and formatting checks only.")
        analysis = {}

    progress("score", "Verifying keywords and calculating score", 90)
    keywords = _normalise_keywords(analysis.get("keywords"), resume_text)
    raw_scores = analysis.get("scores") if isinstance(analysis.get("scores"), dict) else {}
    dimension_scores = {k: _clamp(raw_scores.get(k)) for k in ("skills", "experience", "education", "role_alignment")}

    components = {
        "keywords": _keyword_score(keywords),
        "semantic": semantic_score,
        "ai_fit": _ai_fit_score(dimension_scores),
        "formatting": formatting["score"],
    }
    overall = _overall(components)

    experience = analysis.get("experience") if isinstance(analysis.get("experience"), dict) else {}
    suggestions = []
    for s in analysis.get("suggestions") or []:
        if isinstance(s, str):
            s = {"text": s, "priority": "medium"}
        if isinstance(s, dict) and str(s.get("text", "")).strip():
            pr = str(s.get("priority", "medium")).lower()
            suggestions.append({"text": str(s["text"]).strip(), "priority": pr if pr in IMPORTANCE_WEIGHT else "medium"})
    rewrites = [
        {"before": str(r.get("before", "")).strip(), "after": str(r.get("after", "")).strip()}
        for r in (analysis.get("bullet_rewrites") or [])
        if isinstance(r, dict) and r.get("before") and r.get("after")
    ][:4]

    matched = [k["keyword"] for k in keywords if k["found"]]
    missing = [k["keyword"] for k in keywords if not k["found"]]

    result = {
        # ---- headline ----
        "overall_score": overall,
        "rating": _rating(overall),
        "summary": str(analysis.get("summary") or "").strip(),
        "job_title": str(analysis.get("job_title") or "").strip(),
        "candidate_title": str(analysis.get("candidate_title") or "").strip(),
        # ---- score parts ----
        "components": components,
        "weights": config.SCORE_WEIGHTS,
        "dimension_scores": dimension_scores,
        "experience": {
            "required_years": experience.get("required_years"),
            "candidate_years": experience.get("candidate_years"),
            "verdict": experience.get("verdict") if experience.get("verdict") in {"below", "meets", "exceeds"} else "unknown",
        },
        # ---- details ----
        "keywords": keywords,
        "coverage": coverage,
        "formatting": formatting,
        "strengths": _as_str_list(analysis.get("strengths")),
        "gaps": _as_str_list(analysis.get("gaps")),
        "suggestions": suggestions[:8],
        "bullet_rewrites": rewrites,
        # ---- legacy keys (used by the Streamlit app) ----
        "match_score": semantic_score,
        "matched_keywords": matched,
        "missing_keywords": missing,
        # ---- meta ----
        "warnings": warnings,
        "model": config.LLM_MODEL,
        "provider": PROVIDER_LABELS.get(config.LLM_PROVIDER, config.LLM_PROVIDER),
        "elapsed_seconds": round(time.perf_counter() - started, 2),
        "cached": False,
    }

    if not warnings:  # only cache complete results
        with _cache_lock:
            _cache[cache_key] = result
            while len(_cache) > config.RESULT_CACHE_SIZE:
                _cache.popitem(last=False)

    progress("done", "Analysis complete", 100)
    return result
