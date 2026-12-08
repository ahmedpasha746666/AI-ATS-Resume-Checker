"""Embeddings + cosine similarity (vectorised with NumPy)."""
import threading

import numpy as np

from src import config

_embeddings = None
_lock = threading.Lock()


def get_embeddings():
    """Load the embedding model once (thread-safe) and reuse it."""
    global _embeddings
    if _embeddings is None:
        with _lock:
            if _embeddings is None:
                if config.EMBEDDING_PROVIDER == "openai":
                    from langchain_openai import OpenAIEmbeddings

                    if not config.OPENAI_API_KEY:
                        raise RuntimeError("EMBEDDING_PROVIDER=openai needs OPENAI_API_KEY in .env")
                    _embeddings = OpenAIEmbeddings(model=config.EMBEDDING_MODEL, api_key=config.OPENAI_API_KEY)
                else:
                    from langchain_huggingface import HuggingFaceEmbeddings

                    _embeddings = HuggingFaceEmbeddings(
                        model_name=config.EMBEDDING_MODEL,
                        encode_kwargs={"normalize_embeddings": True},
                    )
    return _embeddings


def embeddings_ready():
    return _embeddings is not None


def warm_up():
    """Load the model and run one tiny embedding so the first real request is fast."""
    get_embeddings().embed_documents(["warm up"])


def embed(texts):
    """Embed a list of strings into an (n, dim) array of unit vectors."""
    if not texts:
        return np.zeros((0, 0), dtype=np.float32)
    vectors = np.asarray(get_embeddings().embed_documents(list(texts)), dtype=np.float32)
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms


def best_matches(resume_chunks, jd_chunks):
    """For each JD chunk, find the most similar resume chunk.

    Returns a list of (score, best_resume_index) tuples, one per JD chunk,
    with scores clipped to 0..1.
    """
    if not resume_chunks or not jd_chunks:
        return []
    resume_vecs = embed([c.page_content for c in resume_chunks])
    jd_vecs = embed([c.page_content for c in jd_chunks])
    sims = jd_vecs @ resume_vecs.T  # cosine similarity, since vectors are unit length
    best_idx = sims.argmax(axis=1)
    best = sims[np.arange(len(jd_chunks)), best_idx]
    return [(float(max(0.0, min(1.0, s))), int(i)) for s, i in zip(best, best_idx)]


# ---- Backwards-compatible helpers (used by older code) ----
def build_store(chunks):
    return embed([c.page_content for c in chunks])


def similarity_scores(resume_store, jd_chunks):
    if resume_store is None or len(resume_store) == 0:
        return []
    jd_vecs = embed([c.page_content for c in jd_chunks])
    return [float(max(0.0, s)) for s in (jd_vecs @ np.asarray(resume_store).T).max(axis=1)]
