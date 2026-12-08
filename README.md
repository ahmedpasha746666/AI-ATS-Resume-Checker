<div align="center">

# 🎯 AI ATS Resume Checker

**See your resume the way an Applicant Tracking System does.**
Upload a resume and a job description. You get an ATS score, verified keyword gaps, a formatting audit and AI-written fixes in an animated dashboard.

[![CI](https://github.com/YOUR_USERNAME/YOUR_REPO/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR_USERNAME/YOUR_REPO/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-gpt--5.4--mini-412991?logo=openai&logoColor=white)

<img src="docs/screenshots/dashboard-light.png" alt="Dashboard (light theme)" width="900">

</div>

---

## Contents

- [Features](#-features)
- [Screenshots](#-screenshots)
- [How the score works](#-how-the-score-works)
- [Tech stack](#-tech-stack)
- [Quick start](#-quick-start)
- [Publish to GitHub](#-publish-to-github)
- [Configuration](#-configuration)
- [API](#-api)
- [Project structure](#-project-structure)
- [Testing & CI](#-testing--ci)
- [Troubleshooting](#-troubleshooting)

---

## ✨ Features

| | |
|---|---|
| **Overall ATS score** | Animated 0–100 gauge with a rating: Excellent / Good / Fair / Needs work |
| **Four score components** | Keyword match · Semantic match · AI recruiter fit · ATS formatting, each with its weight |
| **Verified keywords** | The LLM extracts the JD's keywords, then **every keyword is re-checked against the real resume text**: ✓ exact, ≈ similar skill, ✗ missing |
| **JD coverage chart** | How well each part of the job description is covered. Hover to see the JD text and the closest resume text |
| **AI recruiter review** | Strengths, gaps, prioritised suggestions and before/after **bullet rewrites** |
| **Formatting audit** | 10 rule-based ATS checks: contact info, headings, summary, length, bullets, metrics, action verbs, weak phrases, pronouns, machine readability |
| **Live progress** | Animated "scanning" screen driven by real backend stages (streamed) |
| **Quality of life** | Dark/light theme, recent scans saved in your browser, JSON export, print/PDF, chart table views, mobile layout |
| **Robust backend** | Input validation (type, size, scanned or encrypted PDFs), JSON-mode LLM with retries, graceful fallback when the AI is unavailable, result caching |

---

## 📸 Screenshots

| Upload | Live analysis |
|---|---|
| <img src="docs/screenshots/upload.png" alt="Upload page" width="440"> | <img src="docs/screenshots/analyzing.png" alt="Analyzing screen" width="440"> |

<details>
<summary><b>Full dashboard (dark theme)</b></summary>
<br>
<img src="docs/screenshots/dashboard.png" alt="Full dashboard" width="900">
</details>

> The screenshots use a fictional sample resume and job description.

---

## 🧮 How the score works

```
Overall = 35% Keyword match + 25% Semantic match + 25% AI recruiter fit + 15% ATS formatting
```

| Component | How it is calculated |
|---|---|
| **Keyword match** | The LLM extracts 12–25 JD keywords with importance (high = 3, medium = 2, low = 1). An exact text match counts in full, a synonym the LLM recognised counts 85%, and a missing keyword counts 0. |
| **Semantic match** | Resume and JD are split into ~500-character chunks and embedded. Each JD chunk is matched to its closest resume chunk, and the score is the average cosine similarity × 100. |
| **AI recruiter fit** | The LLM rates skills (35%), experience (35%), role alignment (20%) and education (10%). |
| **ATS formatting** | Deterministic rules in [`src/resume_analyzer.py`](src/resume_analyzer.py). No AI involved. |

If the LLM is unavailable (missing key, rate limit, network error), the app still returns the semantic and formatting results, shows a warning, and rebalances the weights.

```
Browser (React) ──POST /api/analyze/stream──► FastAPI (server.py)
                                                │ 1. data_loader.py      extract text from PDF / DOCX / TXT
                                                │ 2. vector_store.py     embeddings → semantic score + JD coverage
                                                │ 3. resume_analyzer.py  formatting checks
                                                │ 4. llm.py              OpenAI: keywords, fit scores, strengths, gaps, rewrites
                                                │ 5. ats_checker.py      verify keywords, combine scores, cache
Browser ◄──── progress events … then the final result (NDJSON) ──┘
```

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, lucide-react icons, hand-built SVG/CSS charts (no chart library) |
| Backend | FastAPI + Uvicorn, streamed progress (NDJSON) |
| LLM | **OpenAI `gpt-5.4-mini`** via LangChain (`langchain-openai`). Groq is supported as an alternative |
| Embeddings | Hugging Face `all-MiniLM-L6-v2`, running locally (default), or OpenAI `text-embedding-3-small` |
| Documents | pypdf, docx2txt |
| Tooling | pytest, GitHub Actions |

---

## 🚀 Quick start

**Prerequisites:** Python 3.10+, Node.js 18+, and an [OpenAI API key](https://platform.openai.com/api-keys).

```bash
# 1. Clone
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
cd YOUR_REPO

# 2. Backend dependencies (a virtual environment is recommended)
python -m venv venv
# Windows:  .\venv\Scripts\Activate.ps1
# macOS/Linux:  source venv/bin/activate
pip install -r requirements.txt

# 3. API key
cp .env.example .env          # Windows: copy .env.example .env
# then edit .env and set OPENAI_API_KEY=sk-...

# 4. Frontend dependencies
cd frontend && npm install && cd ..
```

### Development: two terminals, with hot reload

```bash
python server.py                # Terminal 1: backend on http://127.0.0.1:8001
cd frontend && npm run dev      # Terminal 2: open http://localhost:5173
```

### Production-style: one server

```bash
cd frontend && npm run build && cd ..
python server.py                # dashboard + API on http://127.0.0.1:8001
```

> With the default local embeddings, the embedding model (~90 MB) downloads the first time the server starts. **Restart the backend after editing `.env`.**

---

## 📦 Publish to GitHub

1. Create an **empty** repository on [github.com/new](https://github.com/new). Don't add a README, `.gitignore` or license, because the project already has them.
2. From the project folder, run:

```bash
git init -b main                     # skip if the folder is already a git repo
git add .
git commit -m "Initial commit: AI ATS Resume Checker"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

3. Replace `YOUR_USERNAME/YOUR_REPO` in this README (the badge and clone links) with your repository path.
4. Open the **Actions** tab on GitHub to see CI run the tests and the frontend build.

> ⚠️ **Never commit `.env`.** It holds your API keys and is already excluded in `.gitignore`. Check with `git status` before your first push: `.env` must not appear in the list. Only `.env.example`, which has placeholder values, belongs in the repo.
> If a key is ever pushed by mistake, revoke it right away in your [OpenAI dashboard](https://platform.openai.com/api-keys) and create a new one.

---

## ⚙️ Configuration

All settings live in `.env` (see [`.env.example`](.env.example)).

| Variable | Default | Description |
|---|---|---|
| `OPENAI_API_KEY` | — | **Required** for the AI analysis |
| `LLM_PROVIDER` | `openai` if `OPENAI_API_KEY` is set, otherwise `groq` | `openai` or `groq` |
| `LLM_MODEL` | `gpt-5.4-mini` (OpenAI) / `openai/gpt-oss-120b` (Groq) | Any chat model your key can use, e.g. `gpt-5.4`, `gpt-4.1-mini` |
| `LLM_TEMPERATURE` | `0.1` | Lower = more consistent. Dropped automatically for models that don't support it |
| `EMBEDDING_PROVIDER` | `huggingface` | `huggingface` (free, local) or `openai` (no download, uses API credits) |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` / `text-embedding-3-small` | Embedding model for the chosen provider |
| `GROQ_API_KEY` | — | Only if `LLM_PROVIDER=groq` |
| `HF_TOKEN` | — | Optional. The default Hugging Face model is public |
| `MAX_UPLOAD_MB` | `10` | Maximum upload size |
| `HOST` / `PORT` | `127.0.0.1` / `8001` | Server address. In development, also update the proxy target in [`frontend/vite.config.js`](frontend/vite.config.js) |

> Different embedding models measure similarity slightly differently, so compare semantic scores only when they come from the same setup.

---

## 🔌 API

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Status, LLM provider/model, embedding model, whether embeddings are loaded |
| `POST` | `/api/analyze` | Multipart form: `resume` (file) plus `jd_text` **or** `jd_file`. Returns the full JSON result |
| `POST` | `/api/analyze/stream` | Same input. Streams NDJSON: `progress` events, `ping` heartbeats, then `result` |

Interactive docs: `http://127.0.0.1:8001/docs`

```bash
curl -X POST http://127.0.0.1:8001/api/analyze \
  -F "resume=@my_resume.pdf" \
  -F "jd_text=We are hiring a Senior Backend Engineer with Python, AWS and Kubernetes…"
```

> **Why heartbeats?** Some antivirus or web-filter tools hold back a browser response that goes quiet (for example during the LLM call) until it finishes. A tiny `ping` line every 0.3 s keeps the progress screen live.

---

## 🗂 Project structure

```
├── server.py                # FastAPI app: API + serves the built dashboard (entry point)
├── src/
│   ├── config.py            # Settings, all overridable from .env
│   ├── llm.py               # Chat model factory: OpenAI (default) or Groq, JSON mode
│   ├── vector_store.py      # Embeddings + vectorised cosine similarity (NumPy)
│   ├── data_loader.py       # PDF/DOCX/TXT → text, cleaning, chunking
│   ├── resume_analyzer.py   # Rule-based ATS formatting checks
│   └── ats_checker.py       # Pipeline: scores, keyword verification, caching, progress events
├── frontend/                # React + Vite dashboard
│   └── src/
│       ├── App.jsx          # Screens: upload → analyzing → dashboard
│       ├── api.js           # Backend client (reads the progress stream)
│       ├── styles.css       # Theme, layout, animations
│       └── components/      # Header, UploadForm, AnalyzingView, Dashboard, charts
├── tests/                   # pytest suite (no API key or model download needed)
├── docs/screenshots/        # Images used in this README
├── .github/workflows/ci.yml # CI: tests + frontend build
├── requirements.txt
├── .env.example             # Template for your .env
└── app.py                   # Legacy Streamlit UI (pip install streamlit; streamlit run app.py)
```

---

## ✅ Testing & CI

```bash
python -m pytest -q
```

The tests cover keyword verification, scoring, LLM-JSON parsing, the formatting audit and document loading. They need no API key and no model download.

On every push and pull request, [GitHub Actions](.github/workflows/ci.yml) runs:
1. **Backend tests** (pytest)
2. **Frontend build** (`npm ci && npm run build`)

---

## 🛠 Troubleshooting

| Problem | Fix |
|---|---|
| Header says **API offline** | Start the backend: `python server.py` |
| Header says **No API key: limited mode** | Add `OPENAI_API_KEY` to `.env`, then restart the backend |
| Header still shows the old model after editing `.env` | Restart the backend. `.env` is only read at startup |
| `401` / `AuthenticationError` | The API key is wrong or revoked |
| `429` / rate limit or quota | Check your OpenAI billing and limits, or use a smaller model |
| `model_not_found` | Your key can't use that `LLM_MODEL` |
| "Very little text could be read" | The PDF is a scanned image. Export a text-based PDF or DOCX |
| Progress jumps straight to 100% | A security tool may be buffering responses (see the heartbeat note above). Try another `PORT` |
| First analysis is slow | The local embedding model is still loading. Wait for **AI ready**, or set `EMBEDDING_PROVIDER=openai` |
