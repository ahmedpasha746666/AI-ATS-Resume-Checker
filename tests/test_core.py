"""Fast tests for the deterministic parts of the pipeline (no API keys or model downloads needed).

Run:  pytest -q
"""
import io
import zipfile

import pytest

from src.ats_checker import _keyword_in_text, _keyword_score, _normalise_keywords, _overall, _parse_llm_json
from src.data_loader import DocumentError, chunk_text, clean_text, extract_text_from_bytes
from src.resume_analyzer import analyze_resume

RESUME = """Jordan Lee
jordan.lee@example.com | +1 555 010 2020 | linkedin.com/in/jordan-lee-demo

Summary
Backend engineer with 5 years of experience building Python services.

Experience
- Built a FastAPI platform serving 1M requests per day
- Reduced infrastructure costs by 25% by migrating to AWS Lambda
- Led a team of 3 engineers to deliver a React dashboard
- Responsible for CI/CD pipelines with GitHub Actions and Docker
- Automated reporting in Python, saving 8 hours per week
- Mentored 2 junior developers

Skills
Python, FastAPI, Node.js, C++, PostgreSQL, Docker, AWS, CI/CD, REST APIs

Education
B.Sc. Computer Science, 2019
"""


# ---------------------------------------------------------------- keyword matching
@pytest.mark.parametrize("keyword,expected", [
    ("Python", True),
    ("C++", True),
    ("Node.js", True),
    ("CI/CD", True),
    ("REST API", True),       # plural in resume
    ("microservices", False),
    ("Java", False),          # must not match "JavaScript"-style substrings
    ("Kubernetes", False),
])
def test_keyword_in_text(keyword, expected):
    assert _keyword_in_text(keyword, RESUME.lower()) is expected


def test_normalise_keywords_verifies_against_resume():
    raw = [
        {"keyword": "Python", "importance": "high", "found": False},       # LLM wrong → exact match wins
        {"keyword": "Kubernetes", "importance": "high", "found": False},
        {"keyword": "Team leadership", "importance": "low", "found": True},  # synonym → semantic
        {"keyword": "python", "importance": "low", "found": True},        # duplicate → dropped
    ]
    kws = {k["keyword"]: k for k in _normalise_keywords(raw, RESUME)}
    assert set(kws) == {"Python", "Kubernetes", "Team leadership"}
    assert kws["Python"]["match_type"] == "exact"
    assert kws["Kubernetes"]["match_type"] == "missing"
    assert kws["Team leadership"]["match_type"] == "semantic"


def test_keyword_score_weights_importance():
    kws = _normalise_keywords([
        {"keyword": "Python", "importance": "high"},
        {"keyword": "Kubernetes", "importance": "high"},
    ], RESUME)
    assert _keyword_score(kws) == 50
    assert _keyword_score([]) is None


def test_overall_rebalances_missing_parts():
    assert _overall({"keywords": None, "semantic": 60, "ai_fit": None, "formatting": 80}) == 68
    assert _overall({"keywords": None, "semantic": None, "ai_fit": None, "formatting": None}) == 0


def test_parse_llm_json_tolerates_fences_and_noise():
    assert _parse_llm_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert _parse_llm_json('Sure! Here it is: {"a": 2} hope it helps') == {"a": 2}


# ---------------------------------------------------------------- formatting audit
def test_analyze_resume_checks_and_stats():
    report = analyze_resume(RESUME)
    checks = {c["id"]: c["status"] for c in report["checks"]}
    assert checks["contact"] == "pass"
    assert checks["sections"] == "pass"
    assert checks["weak_phrases"] == "warn"      # "Responsible for"
    assert checks["length"] in {"warn", "fail"}  # short sample resume
    assert report["stats"]["bullet_points"] == 6
    assert 0 <= report["score"] <= 100


# ---------------------------------------------------------------- document loading
def _make_docx(text):
    body = "".join(f"<w:p><w:r><w:t>{line}</w:t></w:r></w:p>" for line in text.split("\n"))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/document.xml", f'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}</w:body></w:document>')
    return buf.getvalue()


def test_extract_docx_from_memory():
    text = extract_text_from_bytes(_make_docx("Hello\nWorld"), "cv.docx")
    assert "Hello" in text and "World" in text


def test_extract_txt_and_errors():
    assert extract_text_from_bytes(b"  plain   text \r\n", "a.txt") == "plain text"
    with pytest.raises(DocumentError):
        extract_text_from_bytes(b"abc", "image.png")
    with pytest.raises(DocumentError):
        extract_text_from_bytes(b"", "empty.txt")
    with pytest.raises(DocumentError):
        extract_text_from_bytes(b"not a pdf", "broken.pdf")


def test_clean_and_chunk():
    assert clean_text("a b\n\n\n\nc") == "a b\n\nc"
    chunks = chunk_text("word " * 400, metadata={"source": "resume"})
    assert len(chunks) > 1 and all(c.metadata["source"] == "resume" for c in chunks)
