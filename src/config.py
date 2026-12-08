"""Central settings. Every value can be overridden with an environment variable
(or a line in .env), so you never need to edit code to change models or limits.
"""
import os

from dotenv import load_dotenv

load_dotenv()


def _env(name, default):
    value = os.getenv(name)
    return value.strip() if value and value.strip() else default


def _env_float(name, default):
    try:
        return float(_env(name, default))
    except (TypeError, ValueError):
        return default


def _env_int(name, default):
    try:
        return int(_env(name, default))
    except (TypeError, ValueError):
        return default


# ---- API Keys ----
OPENAI_API_KEY = _env("OPENAI_API_KEY", None)
GROQ_API_KEY = _env("GROQ_API_KEY", None)
HF_TOKEN = _env("HF_TOKEN", None)

# ---- LLM ----
# "openai" or "groq". If not set: OpenAI when OPENAI_API_KEY exists, otherwise Groq.
LLM_PROVIDER = _env("LLM_PROVIDER", "openai" if OPENAI_API_KEY else "groq").lower()
DEFAULT_MODELS = {
    "openai": "gpt-5.4-mini",
    "groq": "openai/gpt-oss-120b",
}
LLM_MODEL = _env("LLM_MODEL", DEFAULT_MODELS.get(LLM_PROVIDER, DEFAULT_MODELS["openai"]))
LLM_TEMPERATURE = _env_float("LLM_TEMPERATURE", 0.1)
LLM_TIMEOUT_SECONDS = _env_int("LLM_TIMEOUT_SECONDS", 90)

# ---- Embeddings (used for the semantic match score) ----
# "huggingface" runs locally for free; "openai" uses the OpenAI embeddings API (no model download).
EMBEDDING_PROVIDER = _env("EMBEDDING_PROVIDER", "huggingface").lower()
EMBEDDING_MODEL = _env(
    "EMBEDDING_MODEL",
    "text-embedding-3-small" if EMBEDDING_PROVIDER == "openai" else "sentence-transformers/all-MiniLM-L6-v2",
)

# ---- Chunking ----
CHUNK_SIZE = _env_int("CHUNK_SIZE", 500)
CHUNK_OVERLAP = _env_int("CHUNK_OVERLAP", 50)

# ---- How much text is sent to the LLM (the score always uses the full text) ----
LLM_RESUME_CHARS = _env_int("LLM_RESUME_CHARS", 14000)
LLM_JD_CHARS = _env_int("LLM_JD_CHARS", 8000)

# ---- Upload limits ----
ALLOWED_EXTENSIONS = {"pdf", "docx", "txt"}
MAX_UPLOAD_MB = _env_int("MAX_UPLOAD_MB", 10)
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
MIN_RESUME_CHARS = 150  # less than this usually means a scanned (image) PDF
MIN_JD_CHARS = 60

# ---- Overall ATS score weights (renormalised if a part is unavailable) ----
SCORE_WEIGHTS = {
    "keywords": 0.35,
    "semantic": 0.25,
    "ai_fit": 0.25,
    "formatting": 0.15,
}

# ---- Result cache (same resume + same JD = instant answer) ----
RESULT_CACHE_SIZE = _env_int("RESULT_CACHE_SIZE", 32)

# ---- Web server ----
CORS_ORIGINS = [o.strip() for o in _env("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
