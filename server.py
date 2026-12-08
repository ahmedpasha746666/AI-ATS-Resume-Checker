"""FastAPI backend for the AI ATS Resume Checker.

Run:  uvicorn server:app --port 8001   (or: python server.py)

Endpoints
  GET  /api/health          -> status, model names, whether embeddings are loaded
  POST /api/analyze         -> full JSON result (multipart form)
  POST /api/analyze/stream  -> NDJSON stream: progress events, then the result
If frontend/dist exists (after `npm run build`), the dashboard is served at /.
"""
import asyncio
import json
import logging
import queue
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from src import config, vector_store
from src.ats_checker import check_resume
from src.data_loader import DocumentError, extract_text_from_bytes
from src.llm import PROVIDER_LABELS, llm_configured

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("server")

HEARTBEAT_SECONDS = 0.3

_warmup_error = None


def _warm_up_embeddings():
    """Load the embedding model in the background so the server starts instantly."""
    global _warmup_error
    try:
        vector_store.warm_up()
        log.info("Embedding model ready: %s", config.EMBEDDING_MODEL)
    except Exception as exc:  # e.g. no internet on first run
        _warmup_error = str(exc)
        log.error("Embedding warm-up failed: %s", exc)


@asynccontextmanager
async def lifespan(_app):
    threading.Thread(target=_warm_up_embeddings, daemon=True).start()
    if llm_configured():
        log.info("LLM: %s / %s", PROVIDER_LABELS[config.LLM_PROVIDER], config.LLM_MODEL)
    else:
        log.warning("No API key for LLM provider '%s': AI analysis will be skipped.", config.LLM_PROVIDER)
    yield


app = FastAPI(title="AI ATS Resume Checker", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "llm_configured": llm_configured(),
        "llm_provider": PROVIDER_LABELS.get(config.LLM_PROVIDER, config.LLM_PROVIDER),
        "llm_model": config.LLM_MODEL,
        "embedding_provider": config.EMBEDDING_PROVIDER,
        "embedding_model": config.EMBEDDING_MODEL,
        "embeddings_ready": vector_store.embeddings_ready(),
        "embedding_error": _warmup_error,
        "max_upload_mb": config.MAX_UPLOAD_MB,
    }


async def _read_inputs(resume: UploadFile, jd_text: str | None, jd_file: UploadFile | None):
    """Validate the form and return (resume_text, jd_text). Raises HTTPException(400) on bad input."""
    if resume is None or not resume.filename:
        raise HTTPException(400, "Please upload a resume.")
    try:
        resume_bytes = await resume.read(config.MAX_UPLOAD_BYTES + 1)
        resume_text = await run_in_threadpool(extract_text_from_bytes, resume_bytes, resume.filename)

        final_jd = (jd_text or "").strip()
        if not final_jd and jd_file is not None and jd_file.filename:
            jd_bytes = await jd_file.read(config.MAX_UPLOAD_BYTES + 1)
            final_jd = await run_in_threadpool(extract_text_from_bytes, jd_bytes, jd_file.filename)
    except DocumentError as exc:
        raise HTTPException(400, str(exc))

    if len(resume_text) < config.MIN_RESUME_CHARS:
        raise HTTPException(400, "Very little text could be read from the resume. "
                                 "If it is a scanned/image PDF, export it as a text-based PDF or DOCX.")
    if len(final_jd) < config.MIN_JD_CHARS:
        raise HTTPException(400, "Please paste or upload the full job description.")
    return resume_text, final_jd


@app.post("/api/analyze")
async def analyze(
    resume: UploadFile = File(...),
    jd_text: str | None = Form(None),
    jd_file: UploadFile | None = File(None),
):
    resume_text, final_jd = await _read_inputs(resume, jd_text, jd_file)
    try:
        return await run_in_threadpool(check_resume, resume_text, final_jd)
    except Exception as exc:
        log.exception("Analysis failed")
        raise HTTPException(500, f"Analysis failed: {exc}")


@app.post("/api/analyze/stream")
async def analyze_stream(
    resume: UploadFile = File(...),
    jd_text: str | None = Form(None),
    jd_file: UploadFile | None = File(None),
):
    """Same as /api/analyze but streams newline-delimited JSON events:
       {"type":"progress","stage":..,"message":..,"percent":..}
       {"type":"result","data":{...}}   or   {"type":"error","message":..}
    """
    resume_text, final_jd = await _read_inputs(resume, jd_text, jd_file)
    events_q: queue.Queue = queue.Queue()

    def emit(event):
        events_q.put(event)

    def on_progress(stage, message, percent):
        emit({"type": "progress", "stage": stage, "message": message, "percent": percent})

    def worker():
        try:
            result = check_resume(resume_text, final_jd, on_progress=on_progress)
            emit({"type": "result", "data": result})
        except Exception as exc:
            log.exception("Analysis failed")
            emit({"type": "error", "message": f"Analysis failed: {exc}"})
        finally:
            emit(None)

    async def events():
        yield json.dumps({"type": "progress", "stage": "parse", "message": "Documents parsed",
                          "percent": 10, "resume_chars": len(resume_text), "jd_chars": len(final_jd)}) + "\n"
        threading.Thread(target=worker, daemon=True).start()
        last_sent = time.monotonic()
        while True:
            try:
                event = events_q.get_nowait()
            except queue.Empty:
                # Heartbeat: some antivirus / web-filter tools hold back a response
                # that goes quiet (e.g. during the LLM call) until it finishes.
                # A tiny line every 0.3 s keeps the progress stream live. Clients ignore it.
                if time.monotonic() - last_sent >= HEARTBEAT_SECONDS:
                    last_sent = time.monotonic()
                    yield '{"type": "ping"}\n'
                await asyncio.sleep(0.05)
                continue
            if event is None:
                break
            last_sent = time.monotonic()
            yield json.dumps(event) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


# ---- Serve the built React dashboard (production mode) ----
DIST = Path(__file__).parent / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        candidate = DIST / full_path
        if full_path and candidate.is_file() and DIST in candidate.resolve().parents:
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")


if __name__ == "__main__":
    import os

    import uvicorn

    uvicorn.run("server:app", host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8001")))
